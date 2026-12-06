import axios from 'axios';

const TOKEN_KEY = 'attendify_token';

export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (token) => sessionStorage.setItem(TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api', timeout: 15000 });

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // An expired or revoked token signs the user out
    if (error.response?.status === 401 && !error.config.url.endsWith('/auth/login')) {
      tokenStore.clear();
      window.dispatchEvent(new Event('attendify:logout'));
    }
    error.message = error.response?.data?.message || 'Cannot reach the server. Is the backend running?';
    return Promise.reject(error);
  },
);

export default api;
