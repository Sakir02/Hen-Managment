import axios from 'axios';
import * as SecureStore from 'expo-secure-store';

export const DEFAULT_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL || 'http://172.20.10.10:8000/api/v1';

const CUSTOM_API_URL_KEY = 'custom_api_base_url';

let currentApiBaseUrl = DEFAULT_API_BASE_URL;
export let API_BASE_URL = currentApiBaseUrl;

let sessionExpiredHandler = null;

export function normalizeApiBaseUrl(rawUrl) {
  let cleaned = String(rawUrl || '').trim();
  if (!cleaned) return '';
  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = `http://${cleaned}`;
  }
  cleaned = cleaned.replace(/\/+$/, '');
  if (!/\/api\/v1$/i.test(cleaned)) {
    cleaned = `${cleaned}/api/v1`;
  }
  return cleaned;
}

export function getApiBaseUrl() {
  return currentApiBaseUrl;
}

export async function initApiBaseUrl() {
  try {
    const saved = await SecureStore.getItemAsync(CUSTOM_API_URL_KEY);
    const normalized = normalizeApiBaseUrl(saved);
    if (normalized) {
      currentApiBaseUrl = normalized;
      API_BASE_URL = normalized;
      apiClient.defaults.baseURL = normalized;
    }
  } catch {
    // Keep default URL if SecureStore is unavailable
  }
  return currentApiBaseUrl;
}

export async function setCustomApiBaseUrl(rawUrl) {
  const normalized = normalizeApiBaseUrl(rawUrl);
  if (!normalized) {
    throw new Error('Enter a valid server URL, e.g. http://172.20.10.10:8000/api/v1');
  }
  await SecureStore.setItemAsync(CUSTOM_API_URL_KEY, normalized);
  currentApiBaseUrl = normalized;
  API_BASE_URL = normalized;
  apiClient.defaults.baseURL = normalized;
  return currentApiBaseUrl;
}

export async function resetApiBaseUrl() {
  await SecureStore.deleteItemAsync(CUSTOM_API_URL_KEY);
  currentApiBaseUrl = DEFAULT_API_BASE_URL;
  API_BASE_URL = DEFAULT_API_BASE_URL;
  apiClient.defaults.baseURL = DEFAULT_API_BASE_URL;
  return currentApiBaseUrl;
}

export async function testServerConnection(rawUrl) {
  const targetUrl = normalizeApiBaseUrl(rawUrl || currentApiBaseUrl);
  if (!targetUrl) {
    return { ok: false, url: '', message: 'Enter a valid server URL.' };
  }
  try {
    const res = await axios.get(`${targetUrl}/auth/login/`, {
      timeout: 5000,
      validateStatus: () => true,
    });
    if (res.status === 400) {
      return {
        ok: false,
        url: targetUrl,
        message: `Reached ${targetUrl}, but Django returned HTTP 400 (check ALLOWED_HOSTS in backend/.env).`,
      };
    }
    return {
      ok: true,
      url: targetUrl,
      message: `Connected to ${targetUrl} (HTTP ${res.status}).`,
    };
  } catch (err) {
    return {
      ok: false,
      url: targetUrl,
      message: `Cannot reach ${targetUrl}: ${err?.message || 'Network error'}`,
    };
  }
}

export function setOnSessionExpired(handler) {
  sessionExpiredHandler = handler;
}

export function extractApiError(err, fallback = 'Something went wrong. Please try again.') {
  if (!err?.response) {
    return `Cannot reach server (${currentApiBaseUrl}): ${err?.message || 'Network error'}`;
  }
  const data = err.response.data;
  if (typeof data === 'string') return data;
  if (data?.detail) return String(data.detail);
  if (data && typeof data === 'object') {
    const firstKey = Object.keys(data)[0];
    const val = data[firstKey];
    if (Array.isArray(val) && val.length > 0) return `${firstKey}: ${val[0]}`;
    if (typeof val === 'string') return `${firstKey}: ${val}`;
  }
  return fallback;
}

export const apiClient = axios.create({
  baseURL: currentApiBaseUrl,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

apiClient.interceptors.request.use(async (config) => {
  config.baseURL = currentApiBaseUrl;
  const token = await SecureStore.getItemAsync('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
    config.transformRequest = (data) => data;
  }
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && original && !original._retry && !original.url?.includes('/auth/login/')) {
      original._retry = true;
      const refresh = await SecureStore.getItemAsync('refresh_token');
      if (refresh) {
        try {
          const { data } = await axios.post(`${currentApiBaseUrl}/auth/refresh/`, { refresh }, { timeout: 15000 });
          await SecureStore.setItemAsync('access_token', data.access);
          if (data.refresh) {
            await SecureStore.setItemAsync('refresh_token', data.refresh);
          }
          original.headers.Authorization = `Bearer ${data.access}`;
          return apiClient(original);
        } catch {
          await SecureStore.deleteItemAsync('access_token');
          await SecureStore.deleteItemAsync('refresh_token');
          await SecureStore.deleteItemAsync('user');
          if (sessionExpiredHandler) sessionExpiredHandler();
        }
      } else {
        if (sessionExpiredHandler) sessionExpiredHandler();
      }
    }
    return Promise.reject(error);
  }
);
