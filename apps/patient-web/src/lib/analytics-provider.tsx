'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { POSTHOG_HOST, POSTHOG_KEY } from './env';

const CONSENT_KEY = 'shifobook.analytics-consent.v1';
type Consent = 'accepted' | 'declined';

function readConsent(): Consent | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === 'accepted' || value === 'declined' ? value : null;
  } catch {
    return null;
  }
}

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('Analytics');
  const [consent, setConsent] = useState<Consent | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setConsent(readConsent());
    setChecked(true);
  }, []);

  useEffect(() => {
    if (consent !== 'accepted' || !POSTHOG_KEY) {
      return;
    }
    let cancelled = false;
    void import('posthog-js')
      .then(({ default: posthog }) => {
        if (cancelled) {
          return;
        }
        posthog.init(POSTHOG_KEY, {
          api_host: POSTHOG_HOST,
          capture_pageview: false,
          capture_pageleave: false,
          autocapture: false,
          disable_session_recording: true,
          person_profiles: 'never',
          persistence: 'localStorage',
        });
        window.posthog = posthog;
      })
      .catch(() => {
        // Analytics is strictly optional.
      });
    return () => {
      cancelled = true;
    };
  }, [consent]);

  const decide = (value: Consent) => {
    setConsent(value);
    try {
      window.localStorage.setItem(CONSENT_KEY, value);
    } catch {
      // ignore
    }
  };

  const showBanner = checked && Boolean(POSTHOG_KEY) && consent === null;

  return (
    <>
      {children}
      {showBanner ? (
        <div className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-xl rounded-2xl border border-line bg-surface p-4 shadow-lg md:bottom-6">
          <p className="text-sm font-semibold text-ink">{t('title')}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t('text')}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => decide('accepted')}
              className="min-h-11 flex-1 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground"
            >
              {t('accept')}
            </button>
            <button
              type="button"
              onClick={() => decide('declined')}
              className="min-h-11 flex-1 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink"
            >
              {t('decline')}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
