'use client';

import { useLocale } from 'next-intl';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, type AuthResult, type AuthTokens, type OtpSendResult } from './api';
import {
  clearStoredSession,
  getStoredSession,
  setStoredSession,
  subscribeSession,
  type Session,
  type SessionUser,
} from './session';

interface AuthContextValue {
  ready: boolean;
  user: SessionUser | null;
  session: Session | null;
  telegramLinkToken: string | null;
  sendOtp: (phone: string) => Promise<OtpSendResult>;
  verifyOtp: (phone: string, code: string, fullName?: string) => Promise<AuthResult>;
  loginWithTelegram: (initData: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toApiLanguage(locale: string): 'UZ' | 'RU' | 'EN' {
  switch (locale) {
    case 'ru':
      return 'RU';
    case 'en':
      return 'EN';
    default:
      return 'UZ';
  }
}

function isTokens(result: AuthResult): result is AuthTokens {
  return 'accessToken' in result;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [telegramLinkToken, setTelegramLinkToken] = useState<string | null>(null);
  const validated = useRef(false);

  useEffect(() => {
    const stored = getStoredSession();
    setSession(stored);
    setReady(true);

    const unsubscribe = subscribeSession(() => {
      setSession(getStoredSession());
    });

    if (stored && !validated.current) {
      validated.current = true;
      api
        .me()
        .then(({ user }) => {
          setStoredSession({ ...stored, user });
        })
        .catch(() => {
          // `apiRequest` already attempts a refresh and clears invalid sessions.
        });
    }

    return unsubscribe;
  }, []);

  const acceptResult = useCallback((result: AuthResult): AuthResult => {
    if (isTokens(result)) {
      setStoredSession({
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        expiresAt: Date.now() + result.expiresInSeconds * 1000,
        user: result.user,
      });
      setTelegramLinkToken(null);
    } else {
      setTelegramLinkToken(result.telegramLinkToken);
    }
    return result;
  }, []);

  const sendOtp = useCallback(
    (phone: string) => api.sendOtp(phone, toApiLanguage(locale)),
    [locale],
  );

  const verifyOtp = useCallback(
    async (phone: string, code: string, fullName?: string) => {
      const result = await api.verifyOtp({
        phone,
        code,
        fullName,
        language: toApiLanguage(locale),
        ...(telegramLinkToken ? { telegramLinkToken } : {}),
      });
      return acceptResult(result);
    },
    [acceptResult, locale, telegramLinkToken],
  );

  const loginWithTelegram = useCallback(
    async (initData: string) => {
      const result = await api.loginWithTelegram(initData, toApiLanguage(locale));
      return acceptResult(result);
    },
    [acceptResult, locale],
  );

  const logout = useCallback(async () => {
    const current = getStoredSession();
    if (current) {
      await api.logout(current.refreshToken);
    }
    clearStoredSession();
    setTelegramLinkToken(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const current = getStoredSession();
    if (!current) {
      return;
    }
    const { user } = await api.me();
    setStoredSession({ ...current, user });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      user: session?.user ?? null,
      session,
      telegramLinkToken,
      sendOtp,
      verifyOtp,
      loginWithTelegram,
      logout,
      refreshUser,
    }),
    [
      ready,
      session,
      telegramLinkToken,
      sendOtp,
      verifyOtp,
      loginWithTelegram,
      logout,
      refreshUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
