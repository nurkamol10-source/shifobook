import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/env';

const PRIVATE_PATHS = ['/book', '/bookings', '/labs', '/profile'];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          ...PRIVATE_PATHS,
          ...['uz', 'ru', 'en'].flatMap((locale) =>
            PRIVATE_PATHS.map((path) => `/${locale}${path}`),
          ),
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
