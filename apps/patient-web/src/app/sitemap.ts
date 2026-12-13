import type { MetadataRoute } from 'next';
import { SPECIALTIES, SUPPORTED_LOCALES } from '@shifobook/shared';
import { SITE_URL } from '@/lib/env';

function languages(path: string): Record<string, string> {
  return {
    ...Object.fromEntries(SUPPORTED_LOCALES.map((locale) => [locale, `${SITE_URL}/${locale}${path}`])),
    'x-default': `${SITE_URL}/uz${path}`,
  };
}

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const publicPaths = ['', '/search'];
  const specialtyPaths = SPECIALTIES.slice(0, 12).map(
    (specialty) => `/search?specialty=${specialty.slug}`,
  );

  const entries: MetadataRoute.Sitemap = [];

  for (const path of [...publicPaths, ...specialtyPaths]) {
    for (const locale of SUPPORTED_LOCALES) {
      entries.push({
        url: `${SITE_URL}/${locale}${path}`,
        lastModified: now,
        changeFrequency: path === '' ? 'daily' : 'weekly',
        priority: path === '' ? 1 : 0.8,
        alternates: { languages: languages(path) },
      });
    }
  }

  return entries;
}
