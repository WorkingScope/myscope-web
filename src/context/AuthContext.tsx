'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
  profileImage?: string;
  provider?: string; // 'local', 'google', etc.
  phone?: string;
  phone_verified?: boolean;
  city?: string;
  nic?: string;
}

interface AuthContextType {
  user: User | null;
  // Sentinel: 'cookie' when authenticated via httpOnly cookie, null otherwise.
  // Kept in the interface so existing `if (!token)` checks continue to work.
  token: string | null;
  loading: boolean;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  updateUser: (userData: Partial<User>) => Promise<{ success: boolean; error?: string }>;
  // MyScope is Google-only — these are the sole sign-in entry points. Email/
  // password register + login + OTP verification were removed (the public
  // /register endpoint was the fake-account vector).
  googleLogin: (credential: string) => Promise<{ success: boolean; error?: string }>;
  googleLoginWithAccessToken: (accessToken: string) => Promise<{ success: boolean; error?: string; user?: User }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
const COOKIE_SENTINEL = 'cookie';

type RawUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  created_at: string;
  profile_image?: string;
  google_id?: string;
  phone?: string;
  phone_verified?: boolean;
  city?: string;
  nic?: string;
};

const mapUser = (raw: RawUser): User => ({
  id: raw.id,
  name: raw.name,
  email: raw.email,
  role: raw.role ?? 'user',
  createdAt: raw.created_at,
  profileImage: raw.profile_image,
  provider: raw.google_id ? 'google' : 'local',
  phone: raw.phone,
  phone_verified: raw.phone_verified ?? false,
  city: raw.city,
  nic: raw.nic,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const response = await fetch(`${API_URL}/api/auth/me`, {
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        setUser(mapUser(data.data.user));
        setToken(COOKIE_SENTINEL);
      } else {
        setUser(null);
        setToken(null);
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      setUser(null);
      setToken(null);
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await fetch(`${API_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setUser(null);
      setToken(null);
    }
  };

  const googleLogin = async (credential: string) => {
    try {
      const response = await fetch(`${API_URL}/api/auth/google`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: credential }),
      });

      const data = await response.json();

      if (data.success) {
        setUser(mapUser(data.data.user));
        setToken(COOKIE_SENTINEL);
        return { success: true };
      }
      return { success: false, error: data.message || 'Google login failed' };
    } catch (error) {
      console.error('Google login error:', error);
      return { success: false, error: 'Network error. Please try again.' };
    }
  };

  const googleLoginWithAccessToken = async (accessToken: string) => {
    try {
      const response = await fetch(`${API_URL}/api/auth/google`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken }),
      });
      const data = await response.json();
      if (data.success) {
        const mappedUser = mapUser(data.data.user);
        setUser(mappedUser);
        setToken(COOKIE_SENTINEL);
        // Callers that need to gate on role (e.g. organizer login) can't rely
        // on the `user` state above being committed by the time this promise
        // resolves, so hand it back directly.
        return { success: true, user: mappedUser };
      }
      return { success: false, error: data.message || 'Google login failed' };
    } catch {
      return { success: false, error: 'Network error. Please try again.' };
    }
  };

  const updateUser = async (userData: Partial<User>) => {
    try {
      if (!user) {
        return { success: false, error: 'Not authenticated' };
      }

      // Accept any subset of editable fields (name, email, phone, city)
      const hasUpdate = ['name', 'email', 'phone', 'city'].some(
        (k) => (userData as Record<string, unknown>)[k] !== undefined,
      );
      if (!hasUpdate) {
        return { success: false, error: 'No data provided to update' };
      }

      const response = await fetch(`${API_URL}/api/user/profile`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
      });

      const data = await response.json();

      if (data.success && data.data?.user) {
        setUser(mapUser(data.data.user));
        return { success: true };
      }
      return { success: false, error: data.message || 'Update failed' };
    } catch (error) {
      console.error('Update error:', error);
      return { success: false, error: 'Network error. Please try again.' };
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, logout, checkAuth, updateUser, googleLogin, googleLoginWithAccessToken }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
