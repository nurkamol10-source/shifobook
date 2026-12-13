'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemePreference) => void;
  toggle: () => void;
}

const STORAGE_KEY = 'shifobook.theme.v1';
const ThemeContext = createContext<ThemeContextValue | null>(null);

function readPreference(): ThemePreference | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' || value === 'system' ? value : null;
  } catch {
    return null;
  }
}

function applyClass(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.classList.toggle('dark', resolved === 'dark');
  document.documentElement.style.colorScheme = resolved;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>('system');
  const [systemDark, setSystemDark] = useState(false);
  const [telegramDark, setTelegramDark] = useState<boolean | null>(null);
  const [hasPreference, setHasPreference] = useState(false);

  useEffect(() => {
    const stored = readPreference();
    setHasPreference(stored !== null);
    setThemeState(stored ?? 'system');

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemDark(media.matches);
    const onMedia = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', onMedia);

    const scheme = window.Telegram?.WebApp?.colorScheme;
    if (scheme) {
      setTelegramDark(scheme === 'dark');
    }

    const onTelegram = (event: Event) => {
      const detail = (event as CustomEvent<{ dark: boolean }>).detail;
      if (detail) {
        setTelegramDark(detail.dark);
      }
    };
    window.addEventListener('shifobook:telegram-theme', onTelegram);

    return () => {
      media.removeEventListener('change', onMedia);
      window.removeEventListener('shifobook:telegram-theme', onTelegram);
    };
  }, []);

  const resolvedTheme: ResolvedTheme = useMemo(() => {
    if (theme === 'light' || theme === 'dark') {
      return theme;
    }
    if (!hasPreference && telegramDark !== null) {
      return telegramDark ? 'dark' : 'light';
    }
    return systemDark ? 'dark' : 'light';
  }, [theme, hasPreference, telegramDark, systemDark]);

  useEffect(() => {
    applyClass(resolvedTheme);
  }, [resolvedTheme]);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next);
    setHasPreference(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
  }, []);

  const toggle = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme, toggle }),
    [theme, resolvedTheme, setTheme, toggle],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return context;
}
