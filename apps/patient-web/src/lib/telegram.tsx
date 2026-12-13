'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useAuth } from './auth';

/**
 * Initializes the Telegram Mini App SDK when the page runs inside Telegram and
 * performs initData authentication. In a normal browser this component is inert,
 * so SSR, SEO pages and Playwright tests work without Telegram.
 */
export function TelegramProvider({ children }: { children: ReactNode }) {
  const { loginWithTelegram, session } = useAuth();
  const started = useRef(false);

  useEffect(() => {
    if (started.current || typeof window === 'undefined') {
      return;
    }
    const webApp = window.Telegram?.WebApp;
    const initData = webApp?.initData;
    if (!webApp || !initData) {
      return;
    }
    started.current = true;

    let cleanup: (() => void) | undefined;

    const syncTheme = () => {
      const scheme = window.Telegram?.WebApp?.colorScheme;
      if (scheme) {
        window.dispatchEvent(
          new CustomEvent('shifobook:telegram-theme', { detail: { dark: scheme === 'dark' } }),
        );
      }
    };

    syncTheme();
    webApp.onEvent?.('themeChanged', syncTheme);

    void (async () => {
      try {
        const sdk = await import('@telegram-apps/sdk-react');
        cleanup = sdk.init();
        try {
          sdk.miniApp.mountSync();
        } catch {
          // Older Telegram clients may not expose miniApp state.
        }
        try {
          sdk.miniApp.ready();
        } catch {
          // ignore
        }
        try {
          sdk.viewport.expand();
        } catch {
          // ignore
        }
      } catch {
        // The raw WebApp API below still works without the SDK.
      }

      if (!session) {
        try {
          await loginWithTelegram(initData);
        } catch (error) {
          console.warn('[telegram] automatic sign-in failed', error);
        }
      }
    })();

    return () => {
      cleanup?.();
      webApp.offEvent?.('themeChanged', syncTheme);
    };
    // Intentionally run once per Telegram launch; locale changes do not re-auth.
  }, []);

  return <>{children}</>;
}
