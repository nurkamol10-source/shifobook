import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { getStoredSession, setStoredSession, clearStoredSession } from '@/lib/session';

export interface SessionUser {
  id: string;
  phone: string;
  fullName: string;
  role: string;
  language: "UZ" | "RU" | "EN";
  clinicId: string | null;
  telegramId: string | null;
}

export function useAuth() {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    const stored = getStoredSession();
    if (stored?.accessToken && stored?.user) {
      setUser(stored.user);
    }
    setReady(true);
  }, []);

  const login = (user: SessionUser) => {
    setUser(user);
    const sessionData = { accessToken: 'temp', user };
    setStoredSession({ accessToken: 'temp', user, refreshToken: 'temp-rtoken', expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
  };

  const logout = async () => {
    await clearStoredSession();
    setUser(null);
  };

  const sendOtp = async (phone: string, language: "UZ" | "RU" | "EN") => {
    return await api.sendOtp(phone, language);
  };

  const verifyOtp = async (phone: string, code: string, fullName?: string, language?: string) => {
    return await api.verifyOtp({ phone, code, fullName, language });
  };

  const me = async () => {
    return await api.me();
  };

  return {
    ready,
    user,
    login,
    logout,
    sendOtp,
    verifyOtp,
    me,
  };
}
