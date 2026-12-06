import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('subtrack.access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('subtrack.access_token');
      if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  },
);

export const authApi = {
  register: (payload) => api.post('/api/auth/register', payload),
  login: (payload) => api.post('/api/auth/login', payload),
  me: () => api.get('/api/auth/me'),
  resetPassword: (payload) => api.post('/api/auth/password/reset', payload),
};

export const usersApi = {
  me: () => api.get('/api/users'),
  update: (id, payload) => api.patch(`/api/users/${encodeURIComponent(id)}`, payload),
};

export const paymentsApi = {
  create: (payload) => api.post('/api/payments', payload),
};

export const subscriptionsApi = {
  list: () => api.get('/api/subscriptions'),
  get: (id) => api.get(`/api/subscriptions/${encodeURIComponent(id)}`),
  create: (payload) => api.post('/api/subscriptions', payload),
  update: (id, payload) => api.patch(`/api/subscriptions/${encodeURIComponent(id)}`, payload),
  remove: (id) => api.delete(`/api/subscriptions/${encodeURIComponent(id)}`),
};

export const analyticsApi = {
  get: () => api.get('/api/analytics'),
};

export default api;
