import { apiClient } from './client';
import type {
  Batch,
  Customer,
  DashboardSummary,
  PaginatedResponse,
  Purchase,
  User,
} from '../types';

export const authApi = {
  login: (username: string, password: string) =>
    apiClient.post<{ access: string; refresh: string; user: User }>('/auth/login/', { username, password }),
  logout: (refresh: string) => apiClient.post('/auth/logout/', { refresh }),
  getProfile: () => apiClient.get<User>('/profile/'),
  updateProfile: (payload: Partial<Pick<User, 'full_name' | 'phone'>>) =>
    apiClient.patch<User>('/profile/', payload),
  changePassword: (old_password: string, new_password: string) =>
    apiClient.post('/profile/change-password/', { old_password, new_password }),
};

export const dashboardApi = {
  getSummary: (date?: string) =>
    apiClient.get<DashboardSummary>('/dashboard/summary/', { params: date ? { date } : undefined }),
};

export const usersApi = {
  list: (params?: { search?: string; status?: 'ACTIVE' | 'INACTIVE' | ''; role?: 'USER' | 'ADMIN' | '' }) =>
    apiClient.get<PaginatedResponse<User>>('/users/', { params }),
  get: (id: number) => apiClient.get<User>(`/users/${id}/`),
  create: (formData: FormData) =>
    apiClient.post<User>('/users/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  update: (id: number, payload: FormData | Partial<User>) =>
    apiClient.patch<User>(
      `/users/${id}/`,
      payload,
      payload instanceof FormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined
    ),
  resetPassword: (id: number, payload: { new_password?: string; generate_temp_password?: boolean }) =>
    apiClient.post<{ detail: string; temporary_password?: string }>(`/users/${id}/reset-password/`, payload),
};

export const customersApi = {
  list: (search?: string) =>
    apiClient.get<PaginatedResponse<Customer>>('/customers/', { params: search ? { search } : undefined }),
  create: (payload: Omit<Customer, 'id' | 'created_at'>) =>
    apiClient.post<Customer>('/customers/', payload),
  update: (id: number, payload: Partial<Customer>) =>
    apiClient.patch<Customer>(`/customers/${id}/`, payload),
};

export const assignmentsApi = {
  list: (assigned_user_id?: number) =>
    apiClient.get('/assignments/', { params: assigned_user_id ? { assigned_user_id } : undefined }),
  assign: (customer: number, assigned_user: number, notes?: string) =>
    apiClient.post('/assignments/', { customer, assigned_user, notes }),
  remove: (id: number) => apiClient.delete(`/assignments/${id}/`),
};

export const purchasesApi = {
  list: () => apiClient.get<PaginatedResponse<Purchase>>('/purchases/'),
  create: (payload: Omit<Purchase, 'id' | 'created_by_name' | 'created_at'>) =>
    apiClient.post<Purchase>('/purchases/', payload),
};

export const batchesApi = {
  list: (params?: { date?: string; status?: string }) =>
    apiClient.get<PaginatedResponse<Batch>>('/batches/', { params }),
  get: (id: number) => apiClient.get<Batch>(`/batches/${id}/`),
  allocate: (payload: {
    batch_date: string;
    customer_id: number;
    assigned_user_id: number | null;
    notes?: string;
    items: Array<{
      hen_type: 'MARGA' | 'MARGEE';
      hen_count: number;
      before_cutting_weight_kg?: string;
      selling_rate_per_kg: string;
      purchase_id?: number | null;
    }>;
  }) => apiClient.post<Batch>('/batches/', payload),
  updateWork: (
    id: number,
    payload: {
      assigned_user_id?: number | null;
      notes?: string;
      status?: string;
      items?: Array<{
        hen_type: 'MARGA' | 'MARGEE';
        hen_count?: number;
        before_cutting_weight_kg?: string;
        after_cutting_weight_kg?: string;
        weight_entries?: string[];
        selling_rate_per_kg?: string;
      }>;
    }
  ) => apiClient.patch<Batch>(`/batches/${id}/`, payload),
  uploadPhoto: (id: number, formData: FormData) =>
    apiClient.post(`/batches/${id}/photos/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  deletePhoto: (batchId: number, photoId: number) =>
    apiClient.delete(`/batches/${batchId}/photos/${photoId}/`),
  submit: (id: number) => apiClient.post<Batch>(`/batches/${id}/submit/`),
};

export const billingApi = {
  getCustomerLedger: (customerId: number) => apiClient.get(`/customers/${customerId}/ledger/`),
  recordPayment: (payload: {
    customer: number;
    bill?: number | null;
    payment_date: string;
    amount: string;
    method: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER';
    reference_no?: string;
    notes?: string;
  }) => apiClient.post('/payments/', payload),
  reversePayment: (paymentId: number, reversal_reason: string) =>
    apiClient.post(`/payments/${paymentId}/reverse/`, { reversal_reason }),
  addBillAdjustment: (billId: number, payload: { adjustment_amount: string; reason: string }) =>
    apiClient.post(`/bills/${billId}/adjustments/`, payload),
};

export const whatsappApi = {
  listLogs: (status?: string) =>
    apiClient.get('/whatsapp-logs/', { params: status ? { status } : undefined }),
  retryLog: (id: number) => apiClient.post(`/whatsapp-logs/${id}/retry/`),
};

export const chatApi = {
  listThreads: () => apiClient.get('/chats/threads/'),
  listMessages: (threadId: number) => apiClient.get(`/chats/threads/${threadId}/messages/`),
  sendText: (threadId: number, body_text: string) =>
    apiClient.post(`/chats/threads/${threadId}/messages/`, { message_type: 'TEXT', body_text }),
  sendMedia: (threadId: number, formData: FormData) =>
    apiClient.post(`/chats/threads/${threadId}/messages/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  markRead: (threadId: number) => apiClient.post(`/chats/threads/${threadId}/read/`),
};

export const ratesApi = {
  list: () => apiClient.get('/rates/'),
  create: (payload: {
    hen_type: 'MARGA' | 'MARGEE';
    selling_rate_per_kg: string;
    effective_date: string;
    notes?: string;
  }) => apiClient.post('/rates/', payload),
  update: (
    id: number,
    payload: { selling_rate_per_kg?: string; effective_date?: string; notes?: string }
  ) => apiClient.patch(`/rates/${id}/`, payload),
};
