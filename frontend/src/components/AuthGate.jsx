import React, { useEffect, useState } from 'react';
import { Lock, Radar } from 'lucide-react';
import {
  api,
  extractApiError,
  setCsrfToken,
  setOnUnauthorizedHandler,
} from '../services/api.js';
import { LoadingState } from './StateViews.jsx';

export function AuthGate({ children }) {
  const [state, setState] = useState({
    checking: true,
    authRequired: false,
    authenticated: false,
    sessionLoginEnabled: true,
    reason: null,
  });
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function checkSession() {
    try {
      const res = await api.get('/auth/me');
      setCsrfToken(res.data.csrfToken || null);
      setState({
        checking: false,
        authRequired: Boolean(res.data.authRequired),
        authenticated: Boolean(res.data.authenticated),
        sessionLoginEnabled: Boolean(res.data.sessionLoginEnabled),
        reason: res.data.reason || null,
      });
    } catch (err) {
      setState({
        checking: false,
        authRequired: true,
        authenticated: false,
        sessionLoginEnabled: true,
        reason: null,
      });
      setError(extractApiError(err, 'Unable to verify session with FundFlow API.'));
    }
  }

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      setState((prev) => ({
        ...prev,
        authRequired: true,
        authenticated: false,
        reason: 'expired',
      }));
    });
    checkSession();
  }, []);

  async function handleLogin(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/auth/login', { password });
      setCsrfToken(res.data.csrfToken || null);
      setPassword('');
      setState((prev) => ({ ...prev, authenticated: true, reason: null }));
    } catch (err) {
      setError(extractApiError(err, 'Sign-in failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    setCsrfToken(null);
    setState((prev) => ({ ...prev, authenticated: false, reason: null }));
  }

  if (state.checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <LoadingState label="Checking FundFlow session..." />
      </div>
    );
  }

  if (state.authRequired && !state.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="ff-card w-full max-w-md p-7 space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 shadow-glow">
              <Radar className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">FundFlow</h1>
              <p className="text-xs text-slate-400">Sign in to access your private radar &amp; CRM</p>
            </div>
          </div>

          {state.reason === 'expired' && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              Your session expired. Please sign in again.
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          {state.sessionLoginEnabled ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-300">Admin Password</label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter backend ADMIN_PASSWORD"
                    className="ff-input w-full pl-9"
                  />
                </div>
              </div>
              <button type="submit" disabled={submitting} className="ff-btn-primary w-full">
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <p className="text-xs text-amber-200">
              API authentication is active, but browser login is not configured yet. Set{' '}
              <code className="rounded bg-elevated px-1">ADMIN_PASSWORD</code> on the backend.
            </p>
          )}
        </div>
      </div>
    );
  }

  return typeof children === 'function'
    ? children({ authRequired: state.authRequired, onLogout: handleLogout })
    : children;
}
