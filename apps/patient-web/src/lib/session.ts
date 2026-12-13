import type { Language } from '@shifobook/shared';
import { API_URL } from './env';

export interface SessionUser {
  id: string;
  phone: string;
  fullName: string;
  role: string;
  language: Language;
  clinicId: string | null;
  telegramId: string | null;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: SessionUser;
}

const STORAGE_KEY = 'shifobook.session.v1';

let cached: Session | null | undefined;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function readStorage(): Session | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Session;
    if (!parsed.accessToken || !parsed.refreshToken || !parsed.user) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getStoredSession(): Session | null {
  if (cached === undefined) {
    cached = readStorage();
  }
  return cached;
}

export function setStoredSession(session: Session): void {
  cached = session;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Private mode can reject storage; the in-memory session still works.
    }
  }
  notify();
}

export function clearStoredSession(): void {
  cached = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  notify();
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let refreshPromise: Promise<boolean> | null = null;

/** Rotates the refresh token. Concurrent callers share a single request. */
export async function refreshSession(): Promise<boolean> {
  const current = getStoredSession();
  if (!current?.refreshToken) {
    return false;
  }
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      if (!response.ok) {
        clearStoredSession();
        return false;
      }
      const data = (await response.json()) as {
        accessToken?: string;
        refreshToken?: string;
        expiresInSeconds?: number;
        user?: SessionUser;
      };
      if (!data.accessToken || !data.refreshToken || !data.user) {
        clearStoredSession();
        return false;
      }
      setStoredSession({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        expiresAt: Date.now() + (data.expiresInSeconds ?? 900) * 1000,
        user: data.user,
      });
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}
