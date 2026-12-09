import React, { createContext, useContext, useEffect, useState } from 'react';
import { AdminUser } from '../types/crm';
import { ApiClientError, apiRequest } from '../services/apiClient';

interface BackendAdminDto {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'superadmin';
}

interface AuthContextValue {
  adminUser: AdminUser | null;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerWithInvite: (params: {
    name: string;
    email: string;
    password: string;
    inviteCode: string;
  }) => Promise<{ ok: boolean; error?: string; assignedRole?: AdminUser['role'] }>;
  logout: () => Promise<void>;
  updateProfile: (name: string, email: string) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapBackendAdmin(admin: BackendAdminDto): AdminUser {
  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role === 'superadmin' ? 'Principal Admin' : 'Research Lead',
    status: 'Active',
    lastActive: new Date().toISOString().slice(0, 16).replace('T', ' '),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    async function hydrateSession() {
      try {
        const data = await apiRequest<{ admin: BackendAdminDto }>('/api/auth/me');
        if (active && data?.admin) {
          setAdminUser(mapBackendAdmin(data.admin));
        }
      } catch {
        if (active) {
          setAdminUser(null);
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    void hydrateSession();
    return () => {
      active = false;
    };
  }, []);

  const login: AuthContextValue['login'] = async (email, password) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password || password.length < 8) {
      return {
        ok: false,
        error: 'Please enter a valid admin email and password (at least 8 characters).',
      };
    }

    try {
      const data = await apiRequest<{ admin: BackendAdminDto }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      setAdminUser(mapBackendAdmin(data.admin));
      return { ok: true };
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Unable to sign in. Please check your credentials.';
      return { ok: false, error: msg };
    }
  };

  const registerWithInvite: AuthContextValue['registerWithInvite'] = async ({
    name,
    email,
    password,
    inviteCode,
  }) => {
    if (!name.trim() || !email.trim() || !inviteCode.trim() || password.length < 10) {
      return {
        ok: false,
        error: 'Complete all fields with a valid invitation token and password (at least 10 characters).',
      };
    }

    try {
      const data = await apiRequest<{ admin: BackendAdminDto }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          invitationToken: inviteCode.trim(),
        }),
      });
      const mapped = mapBackendAdmin(data.admin);
      return { ok: true, assignedRole: mapped.role };
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Invitation registration failed.';
      return { ok: false, error: msg };
    }
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network failures during logout so local state still clears
    }
    setAdminUser(null);
  };

  const updateProfile = (name: string, email: string) => {
    if (!adminUser) return;
    setAdminUser({ ...adminUser, name, email });
  };

  return (
    <AuthContext.Provider
      value={{
        adminUser,
        authLoading,
        login,
        registerWithInvite,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
