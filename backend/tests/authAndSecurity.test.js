import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  createSessionToken,
  optionalApiAuth,
  verifySessionToken,
} from '../src/middleware/authGuard.js';

function withEnvOverrides(overrides, fn) {
  const saved = {};
  for (const [k, v] of Object.entries(overrides)) {
    saved[k] = env[k];
    env[k] = v;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [k, v] of Object.entries(saved)) env[k] = v;
    });
}

function makeMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('session tokens verify validly, reject tampering, and enforce expiry', () => {
  const nowMs = Date.UTC(2026, 11, 25, 10, 0, 0);
  const { token, csrf } = createSessionToken({ ttlHours: 2, nowMs });

  const ok = verifySessionToken(token, { nowMs: nowMs + 60 * 1000 });
  assert.equal(ok.valid, true);
  assert.equal(ok.payload.csrf, csrf);

  const tampered = verifySessionToken(`${token.slice(0, -2)}xx`, { nowMs });
  assert.equal(tampered.valid, false);
  assert.equal(tampered.reason, 'invalid_signature');

  const expired = verifySessionToken(token, { nowMs: nowMs + 3 * 3600 * 1000 });
  assert.equal(expired.valid, false);
  assert.equal(expired.reason, 'expired');
});

test('session cookie headers enforce HttpOnly, SameSite=Lax, and Max-Age=0 on logout', () => {
  const header = buildSessionCookieHeader('abc.def', 3600);
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=Lax/);
  assert.match(header, /Max-Age=3600/);

  const cleared = buildClearSessionCookieHeader();
  assert.match(cleared, /Max-Age=0/);
});

test('optionalApiAuth blocks unauthenticated access, enforces Bearer token, CSRF, and Origin', async () => {
  await withEnvOverrides(
    {
      adminPassword: 'strong-test-password',
      apiAccessToken: 'secret-script-token',
      sessionSecret: 'test-session-secret-key',
      isProduction: true,
      frontendUrl: 'https://fundflow.vercel.app',
    },
    async () => {
      // 1. Unauthenticated request -> 401
      const res1 = makeMockRes();
      let next1 = false;
      optionalApiAuth({ method: 'GET', headers: {} }, res1, () => { next1 = true; });
      assert.equal(next1, false);
      assert.equal(res1.statusCode, 401);

      // 2. Wrong Bearer token -> 403
      const res2 = makeMockRes();
      let next2 = false;
      optionalApiAuth({ method: 'POST', headers: { authorization: 'Bearer wrong' } }, res2, () => { next2 = true; });
      assert.equal(next2, false);
      assert.equal(res2.statusCode, 403);

      // 3. Valid Bearer token bypasses CSRF (CLI/script access)
      const res3 = makeMockRes();
      let next3 = false;
      optionalApiAuth({ method: 'POST', headers: { authorization: 'Bearer secret-script-token' } }, res3, () => { next3 = true; });
      assert.equal(next3, true);

      // 4. Valid session cookie GET passes
      const { token, csrf } = createSessionToken();
      const res4 = makeMockRes();
      let next4 = false;
      optionalApiAuth({ method: 'GET', headers: { cookie: `ff_session=${encodeURIComponent(token)}` } }, res4, () => { next4 = true; });
      assert.equal(next4, true);

      // 5. Valid session cookie POST WITHOUT CSRF -> 403
      const res5 = makeMockRes();
      let next5 = false;
      optionalApiAuth(
        { method: 'POST', headers: { cookie: `ff_session=${encodeURIComponent(token)}`, origin: 'https://fundflow.vercel.app' } },
        res5,
        () => { next5 = true; }
      );
      assert.equal(next5, false);
      assert.equal(res5.statusCode, 403);
      assert.equal(res5.body.code, 'CSRF_INVALID');

      // 6. Valid session cookie POST with UNTRUSTED Origin -> 403
      const res6 = makeMockRes();
      let next6 = false;
      optionalApiAuth(
        {
          method: 'POST',
          headers: {
            cookie: `ff_session=${encodeURIComponent(token)}`,
            origin: 'https://evil-attacker.com',
            'x-csrf-token': csrf,
          },
        },
        res6,
        () => { next6 = true; }
      );
      assert.equal(next6, false);
      assert.equal(res6.statusCode, 403);
      assert.equal(res6.body.code, 'INVALID_ORIGIN');

      // 7. Valid session cookie POST with matching Origin + CSRF -> PASS
      const res7 = makeMockRes();
      let next7 = false;
      optionalApiAuth(
        {
          method: 'POST',
          headers: {
            cookie: `ff_session=${encodeURIComponent(token)}`,
            origin: 'https://fundflow.vercel.app',
            'x-csrf-token': csrf,
          },
        },
        res7,
        () => { next7 = true; }
      );
      assert.equal(next7, true);
    }
  );
});

test('HTTP auth lifecycle: /api/ping public, login rejects bad password, accepts good password, logout clears cookie', async () => {
  await withEnvOverrides(
    {
      adminPassword: 'correct-horse-battery',
      sessionSecret: 'integration-secret',
      isProduction: false,
      frontendUrl: 'http://localhost:5173',
    },
    async () => {
      const server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const port = server.address().port;
      const base = `http://127.0.0.1:${port}`;

      try {
        // Public ping works
        const ping = await fetch(`${base}/api/ping`);
        assert.equal(ping.status, 200);
        const pingData = await ping.json();
        assert.equal(pingData.version, '3.0.0');

        // Unauthenticated protected read -> 401
        const unauth = await fetch(`${base}/api/sources`);
        assert.equal(unauth.status, 401);

        // Wrong password -> 401
        const badLogin = await fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: 'wrong' }),
        });
        assert.equal(badLogin.status, 401);

        // Valid login -> 200 + HttpOnly cookie + csrfToken
        const goodLogin = await fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: 'correct-horse-battery' }),
        });
        assert.equal(goodLogin.status, 200);
        const setCookie = goodLogin.headers.get('set-cookie') || '';
        assert.match(setCookie, /ff_session=/);
        assert.match(setCookie, /HttpOnly/);
        const loginData = await goodLogin.json();
        assert.ok(loginData.csrfToken);

        // /api/auth/me confirms authenticated
        const cookiePair = setCookie.split(';')[0];
        const me = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookiePair } });
        const meData = await me.json();
        assert.equal(meData.authenticated, true);

        // Logout clears cookie
        const logout = await fetch(`${base}/api/auth/logout`, { method: 'POST' });
        assert.equal(logout.status, 200);
        assert.match(logout.headers.get('set-cookie') || '', /Max-Age=0/);
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    }
  );
});
