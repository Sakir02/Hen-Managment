import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Auth Storage Service
 * Handles JWT access & refresh tokens securely with AsyncStorage persistence.
 * Prepares the mobile application for Django SimpleJWT backend authentication.
 */
const STORAGE_KEY = '@hen_mgmt_auth_session';

let inMemoryTokens = {
  accessToken: null,
  refreshToken: null,
  user: null,
};

export const authStorage = {
  async setSession(tokens, user) {
    inMemoryTokens = {
      accessToken: tokens.access || tokens.accessToken || null,
      refreshToken: tokens.refresh || tokens.refreshToken || null,
      user: user || null,
    };
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(inMemoryTokens));
    } catch (e) {
      // Fallback to in-memory on storage error
    }
    return true;
  },

  async getAccessToken() {
    if (inMemoryTokens.accessToken) return inMemoryTokens.accessToken;
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        inMemoryTokens = JSON.parse(stored);
        return inMemoryTokens.accessToken;
      }
    } catch (e) {}
    return null;
  },

  async getRefreshToken() {
    if (inMemoryTokens.refreshToken) return inMemoryTokens.refreshToken;
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        inMemoryTokens = JSON.parse(stored);
        return inMemoryTokens.refreshToken;
      }
    } catch (e) {}
    return null;
  },

  async getUser() {
    if (inMemoryTokens.user) return inMemoryTokens.user;
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        inMemoryTokens = JSON.parse(stored);
        return inMemoryTokens.user;
      }
    } catch (e) {}
    return null;
  },

  async clearSession() {
    inMemoryTokens = {
      accessToken: null,
      refreshToken: null,
      user: null,
    };
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
    return true;
  },

  isAuthenticated() {
    return !!inMemoryTokens.accessToken || !!inMemoryTokens.user;
  }
};
