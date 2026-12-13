import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Meta' });
  return {
    title: t('bookingsTitle'),
    robots: { index: false, follow: false, nocache: true },
  };
}

export default function BookingsLayout({ children }: { children: ReactNode }) {
  return children;
}
