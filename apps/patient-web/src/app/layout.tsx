import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { BottomNav } from '@/components/bottom-nav';
import { AnalyticsProvider } from '@/lib/analytics-provider';
import { AuthProvider } from '@/lib/auth';
import { SITE_URL } from '@/lib/env';
import { TelegramProvider } from '@/lib/telegram';
import { ThemeProvider } from '@/lib/theme';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'ShifoBook — Toshkentda shifokorga onlayn navbat',
    template: '%s | ShifoBook',
  },
  description:
    "Toshkentdagi tasdiqlangan klinikalar, aniq narxlar va onlayn navbat. Payme yoki Click bilan to'lang.",
  applicationName: 'ShifoBook',
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    siteName: 'ShifoBook',
    locale: 'uz_UZ',
    images: ['/og-default.svg'],
  },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1120' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        {/* Theme initialization moved to ThemeClient useEffect; no inline script with window/doc */}
      </head>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ThemeProvider>
            <AuthProvider>
              <TelegramProvider>
                <AnalyticsProvider>
                  <div className="flex min-h-dvh flex-col">
                    <SiteHeader />

                    <BottomNav />

                    <SiteFooter />

                    {children}
                  </div>
                </AnalyticsProvider>
              </TelegramProvider>
            </AuthProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}