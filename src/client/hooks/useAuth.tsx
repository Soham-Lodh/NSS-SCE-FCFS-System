import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api.ts';

export interface AdminUser {
  username: string;
  role: string;
}

interface AuthContextType {
  admin: AdminUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<any>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const checkAuth = useCallback(async () => {
    try {
      const data = await api.adminMe();
      if (data && data.username) {
        setAdmin({ username: data.username, role: data.role || 'admin' });
      } else {
        setAdmin(null);
      }
    } catch {
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = async (username: string, password: string) => {
    const data = await api.adminLogin(username, password);
    const user: AdminUser = { username: data.username, role: data.role || 'admin' };
    setAdmin(user);
    return data;
  };

  const logout = async () => {
    try {
      await api.adminLogout();
    } catch {
      // ignore
    }
    setAdmin(null);
  };

  const value: AuthContextType = {
    admin,
    loading,
    isAuthenticated: Boolean(admin),
    login,
    logout,
    refresh: checkAuth
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
