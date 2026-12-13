'use client';

import { useEffect, useState } from 'react';

export function ThemeProvider() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    try {
      // Check stored preference first
      const stored = localStorage.getItem('shifobook.theme.v1');
      if (stored === 'dark') {
        setIsDark(true);
      } else if (stored === 'light') {
        setIsDark(false);
      } else {
        // Check Telegram WebApp colorScheme if available
        if (typeof window !== 'undefined' && window.Telegram && window.Telegram.WebApp) {
          const tg = window.Telegram.WebApp;
          if (tg.colorScheme) {
            setIsDark(tg.colorScheme === 'dark');
          }
        }
        // Fall back to system preference
        if (typeof window !== 'undefined' && window.matchMedia) {
          const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
          setIsDark(prefersDark);
        }
      }
      
      if (isDark) {
        document.documentElement.classList.toggle('dark', true);
        document.documentElement.style.colorScheme = 'dark';
      } else {
        document.documentElement.classList.toggle('dark', false);
        document.documentElement.style.colorScheme = 'light';
      }
    } catch (error) {
      console.error('Theme initialization error:', error);
    }
  }, [isDark]);

  // Re-apply on theme change
  useEffect(() => {
    try {
      if (isDark) {
        document.documentElement.classList.toggle('dark', true);
        document.documentElement.style.colorScheme = 'dark';
      } else {
        document.documentElement.classList.toggle('dark', false);
        document.documentElement.style.colorScheme = 'light';
      }
    } catch (error) {
      console.error('Theme update error:', error);
    }
  }, [isDark]);

  return null;
}
