import { apiClient } from './client';

export const authApi = {
  login: (username, password) =>
    apiClient.post('/auth/login/', { username, password }),
  logout: (refresh) =>
    apiClient.post('/auth/logout/', { refresh }),
  getProfile: () => apiClient.get('/profile/'),
  updateProfile: (payload, onUploadProgress) =>
    apiClient.patch('/profile/', payload, { onUploadProgress }),
  changePassword: (old_password, new_password) =>
    apiClient.post('/profile/change-password/', { old_password, new_password }),
};

export const dashboardApi = {
  getSummary: (date) =>
    apiClient.get('/dashboard/summary/', { params: date ? { date } : undefined }),
};

export const assignmentsApi = {
  list: (assigned_user_id) =>
    apiClient.get('/assignments/', { params: assigned_user_id ? { assigned_user_id } : undefined }),
  assign: (customer, assigned_user, notes) =>
    apiClient.post('/assignments/', { customer, assigned_user, notes }),
  remove: (id) => apiClient.delete(`/assignments/${id}/`),
};

export const customersApi = {
  list: (search) => apiClient.get('/customers/', { params: search ? { search } : undefined }),
  get: (id) => apiClient.get(`/customers/${id}/`),
  create: (payload) => apiClient.post('/customers/', payload),
  update: (id, payload) => apiClient.patch(`/customers/${id}/`, payload),
  getLedger: (id) => apiClient.get(`/customers/${id}/ledger/`),
};

export const billingApi = {
  listBills: () => apiClient.get('/bills/'),
  listPayments: (customer_id) =>
    apiClient.get('/payments/', { params: customer_id ? { customer_id } : undefined }),
  recordPayment: (payload) => apiClient.post('/payments/', payload),
  reversePayment: (paymentId, reversal_reason) =>
    apiClient.post(`/payments/${paymentId}/reverse/`, { reversal_reason }),
  addAdjustment: (billId, payload) =>
    apiClient.post(`/bills/${billId}/adjustments/`, payload),
};

export const usersApi = {
  list: (params) => apiClient.get('/users/', { params }),
  listActiveStaff: () => apiClient.get('/users/', { params: { status: 'ACTIVE', role: 'USER' } }),
  get: (id) => apiClient.get(`/users/${id}/`),
  create: (formData) => apiClient.post('/users/', formData),
  update: (id, payload) => apiClient.patch(`/users/${id}/`, payload),
  resetPassword: (id, payload) => apiClient.post(`/users/${id}/reset-password/`, payload),
};

export const ratesApi = {
  list: () => apiClient.get('/rates/'),
  create: (payload) => apiClient.post('/rates/', payload),
  update: (id, payload) => apiClient.patch(`/rates/${id}/`, payload),
};

export const batchesApi = {
  list: (params) => apiClient.get('/batches/', { params }),
  get: (id) => apiClient.get(`/batches/${id}/`),
  create: (payload) => apiClient.post('/batches/', payload),
  updateWork: (id, payload) => apiClient.patch(`/batches/${id}/`, payload),
  uploadPhoto: (id, formData, onUploadProgress) =>
    apiClient.post(`/batches/${id}/photos/`, formData, { onUploadProgress }),
  deletePhoto: (batchId, photoId) =>
    apiClient.delete(`/batches/${batchId}/photos/${photoId}/`),
  submit: (id) => apiClient.post(`/batches/${id}/submit/`),
};

export const chatApi = {
  listThreads: () => apiClient.get('/chats/threads/'),
  listMessages: (threadId) => apiClient.get(`/chats/threads/${threadId}/messages/`),
  sendText: (threadId, body_text, client_temp_id) =>
    apiClient.post(`/chats/threads/${threadId}/messages/`, {
      message_type: 'TEXT',
      body_text,
      client_temp_id,
    }),
  sendMedia: (threadId, formData, onUploadProgress) =>
    apiClient.post(`/chats/threads/${threadId}/messages/`, formData, { onUploadProgress }),
  markRead: (threadId) => apiClient.post(`/chats/threads/${threadId}/read/`),
};
