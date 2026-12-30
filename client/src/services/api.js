import axios from 'axios';

const GUEST_STORAGE_KEY = 'pw_guest_id';

function getGuestId() {
  try {
    let id = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!id) {
      id = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `guest_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(GUEST_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true, // Send cookies
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const guestId = getGuestId();
  if (guestId) {
    config.headers['x-guest-id'] = guestId;
  }
  return config;
});

// Response interceptor for consistent error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.message || error.message || 'Something went wrong';
    return Promise.reject(new Error(message));
  }
);

// ─── Auth ────────────────────────────────────────────────────────────────────
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  getMe: () => api.get('/auth/me'),
};

// ─── Products ─────────────────────────────────────────────────────────────── 
export const productsAPI = {
  getAll: (params) => api.get('/products', { params }),
  suggestions: (params) => api.get('/products/suggestions', { params }),
  search: (params) => api.get('/products/search', { params }),
  getById: (id) => api.get(`/products/${id}`),
  getHistory: (id, params) => api.get(`/products/${id}/history`, { params }),
  compare: (id) => api.get(`/products/${id}/compare`),
  lookupUrl: (data) => api.post('/products/lookup-url', data),
  addObservation: (id, data) => api.post(`/products/${id}/observations`, data),
};

// ─── Tracked Products ─────────────────────────────────────────────────────── 
export const trackedAPI = {
  getAll: () => api.get('/tracked-products'),
  add: (data) => api.post('/tracked-products', data),
  update: (id, data) => api.patch(`/tracked-products/${id}`, data),
  remove: (id) => api.delete(`/tracked-products/${id}`),
};

// ─── Alerts ───────────────────────────────────────────────────────────────── 
export const alertsAPI = {
  getAll: (params) => api.get('/alerts', { params }),
  create: (data) => api.post('/alerts', data),
  update: (id, data) => api.patch(`/alerts/${id}`, data),
  delete: (id) => api.delete(`/alerts/${id}`),
  reset: (id) => api.post(`/alerts/${id}/reset`),
};

// ─── Notifications ────────────────────────────────────────────────────────── 
export const notificationsAPI = {
  getAll: (params) => api.get('/notifications', { params }),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
};

// ─── Price Checks ─────────────────────────────────────────────────────────── 
export const priceCheckAPI = {
  trigger: (listingId) => api.post(`/price-check/${listingId}`),
  getStatus: (adminSecret) =>
    api.get('/admin/status', {
      headers: adminSecret ? { 'x-admin-secret': adminSecret } : undefined,
    }),
};

// ─── Dashboard ────────────────────────────────────────────────────────────── 
export const dashboardAPI = {
  getStats: () => api.get('/dashboard/stats'),
};

// ─── Import ───────────────────────────────────────────────────────────────── 
export const importAPI = {
  uploadCSV: (formData, adminSecret) =>
    api.post('/import/historical-prices', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        ...(adminSecret ? { 'x-admin-secret': adminSecret } : {}),
      },
    }),
};

export default api;
