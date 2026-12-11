import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    const isAuthCheck = url.includes('/auth/login') || url.includes('/auth/me') || url.includes('/auth/logout');
    const path = window.location.pathname;
    if (status === 401 && !isAuthCheck && !path.startsWith('/profile') && path !== '/login') {
      window.location.assign('/login');
    }
    return Promise.reject(error);
  }
);

export default api;
