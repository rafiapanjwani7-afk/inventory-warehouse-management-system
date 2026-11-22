
import axios from 'axios';

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();

const isLocalApiUrl = /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?(?:\/|$)/i.test(
  configuredApiUrl || ''
);

const apiBaseUrl = import.meta.env.PROD
  ? configuredApiUrl && !isLocalApiUrl
    ? configuredApiUrl
    : 'https://inventory-warehouse-management-syst-mocha.vercel.app/api'
  : configuredApiUrl || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: apiBaseUrl,
});

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');

      window.dispatchEvent(new Event('stockflow:unauthorized'));
    }

    return Promise.reject(error);
  }
);

export default api;
