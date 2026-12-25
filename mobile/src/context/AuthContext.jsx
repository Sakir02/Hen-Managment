import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { initApiBaseUrl, setOnSessionExpired } from '../api/client';
import { authApi } from '../api/endpoints';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(async () => {
    await SecureStore.deleteItemAsync('access_token');
    await SecureStore.deleteItemAsync('refresh_token');
    await SecureStore.deleteItemAsync('user');
    await SecureStore.deleteItemAsync('session_only');
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const { data } = await authApi.getProfile();
    setUser(data);
    await SecureStore.setItemAsync('user', JSON.stringify(data));
    return data;
  }, []);

  useEffect(() => {
    setOnSessionExpired(() => {
      setUser(null);
    });
    const restoreSession = async () => {
      try {
        await initApiBaseUrl();
        const sessionOnly = await SecureStore.getItemAsync('session_only');
        if (sessionOnly === 'true') {
          await clearSession();
          setIsLoading(false);
          return;
        }
        const token = await SecureStore.getItemAsync('access_token');
        if (!token) {
          setIsLoading(false);
          return;
        }
        await refreshProfile();
      } catch {
        await clearSession();
      } finally {
        setIsLoading(false);
      }
    };
    restoreSession();
  }, [clearSession, refreshProfile]);

  const login = async (username, password, rememberMe = true) => {
    const { data } = await authApi.login(username, password);
    await SecureStore.setItemAsync('access_token', data.access);
    await SecureStore.setItemAsync('refresh_token', data.refresh);
    await SecureStore.setItemAsync('user', JSON.stringify(data.user));
    if (rememberMe) {
      await SecureStore.setItemAsync('remembered_username', username);
      await SecureStore.deleteItemAsync('session_only');
    } else {
      await SecureStore.deleteItemAsync('remembered_username');
      await SecureStore.setItemAsync('session_only', 'true');
    }
    setUser(data.user);
  };

  const logout = async () => {
    const refresh = await SecureStore.getItemAsync('refresh_token');
    try {
      if (refresh) await authApi.logout(refresh);
    } catch {
      // Ignore network errors during logout; clear local tokens regardless
    } finally {
      await clearSession();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAdmin: user?.role === 'ADMIN',
        login,
        logout,
        refreshProfile,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
