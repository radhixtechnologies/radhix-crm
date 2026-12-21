import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || (
  import.meta.env.PROD ? 'https://api.radhix.com/api' : 'http://localhost:5000/api'
);

export const SERVER_ORIGIN = API_URL.replace(/\/api\/?$/, '');

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add token to requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Handle response errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Handle connection refused errors
    if (error.code === 'ERR_NETWORK' || error.code === 'ECONNREFUSED' || error.message?.includes('ERR_CONNECTION_REFUSED')) {
      console.error('❌ Cannot connect to backend server');
      console.error('   Backend URL:', API_URL);
      console.error('   Error:', error.message);
      console.error('   Please ensure the backend server is running on port 5000');
      console.error('   Run: cd server && npm run dev');

      // Show user-friendly error message
      if (error.config && !error.config._retry) {
        error.config._retry = true;
        const errorMessage = `Cannot connect to server at ${API_URL}`;
        console.error(errorMessage);
      }
      if (!error.response) {
        error.response = {
          status: 0,
          data: {
            success: false,
            message: `Cannot reach backend server (${API_URL}). Start it with: cd server && npm run dev`,
          },
        };
      }
    } else if (error.response && (!error.response.data || typeof error.response.data !== 'object' || !error.response.data.message)) {
      const status = error.response.status;
      if (status === 404) {
        error.response.data = {
          success: false,
          message: `API route not found (404): ${error.config?.url || ''}. Restart backend server to load new routes.`,
        };
      } else if (status >= 500) {
        error.response.data = {
          success: false,
          message: `Server error (${status}) on ${error.config?.url || ''}. Check backend terminal logs.`,
        };
      }
    }

    const active = localStorage.getItem('token');
    const sent = error.config?.headers?.Authorization;
    if (error.response?.status === 401 && active && sent === 'Bearer ' + active) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('sessionId');
      // Do not reload or redirect if already on login or public routes to prevent infinite refresh loops
      const publicPaths = ['/login', '/signup', '/forgot-password', '/reset-password', '/forms', '/quote', '/portal', '/contract', '/f/', '/book', '/offer', '/pricing', '/book-demo', '/contact', '/privacy', '/terms', '/refund-policy', '/data-deletion', '/status', '/changelog', '/developers'];
      const isPublicPath = window.location.pathname === '/' || publicPaths.some((p) => window.location.pathname.startsWith(p));
      if (!isPublicPath) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;

