import axios from 'axios';

// Defaults to same-origin '/api' so Vercel rewrites enable SameSite=Lax HttpOnly session cookies.
// Never put API_ACCESS_TOKEN, ADMIN_PASSWORD, or any backend secret in VITE_* env vars.
const baseURL = import.meta.env.VITE_API_URL || '/api';

// Held strictly in JS memory (never localStorage or sessionStorage).
let csrfToken = null;
let onUnauthorizedHandler = null;

export function setCsrfToken(token) {
  csrfToken = token || null;
}

export function setOnUnauthorizedHandler(fn) {
  onUnauthorizedHandler = typeof fn === 'function' ? fn : null;
}

export const api = axios.create({
  baseURL,
  timeout: 20000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const method = String(config.method || 'get').toUpperCase();
  if (csrfToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    config.headers = config.headers || {};
    config.headers['x-csrf-token'] = csrfToken;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl = String(error?.config?.url || '');
    if (status === 401 && !reqUrl.includes('/auth/') && onUnauthorizedHandler) {
      csrfToken = null;
      onUnauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

export function extractApiError(error, fallback = 'Something went wrong') {
  return error?.response?.data?.error || error?.message || fallback;
}
