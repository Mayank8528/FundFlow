import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function extractApiError(error, fallback = 'Something went wrong') {
  return error?.response?.data?.error || error?.message || fallback;
}
