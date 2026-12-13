---
name: seo-schema-skill
description: ShifoBook SEO rules — Schema.org JSON-LD (MedicalClinic, Physician, MedicalProcedure), dynamic uz/ru metadata, OpenGraph, hreflang, local Tashkent keyword targeting, noindex for private routes. Use for public patient-web pages and doctor/clinic profiles.
---

# seo-schema-skill

## 1. Goals

Rank for high-intent local queries in Tashkent, in Uzbek and Russian, e.g.:

- `MRT narxi Toshkent` / `МРТ цена Ташкент`
- `Stomatolog Chilonzor` / `Стоматолог Чиланзар`
- `UZI qancha turadi` / `УЗИ сколько стоит`
- `Bolalar shifokori Yunusobod` / `Детский врач Юнусабад`

Every indexable page must have: localized title/description, canonical, hreflang for `uz`/`ru`
(and `en` when meaningful), OpenGraph/Twitter tags, and structured data.

## 2. Metadata (`generateMetadata`)

```ts
export async function generateMetadata({ params }): Promise<Metadata> {
  const doctor = await getDoctor(params.id);
  const t = await getTranslations({ locale: params.locale, namespace: 'DoctorMeta' });
  return {
    title: t('title', {
      name: doctor.fullName,
      specialty: doctor.specialtyName,
      district: doctor.district,
    }),
    description: t('description', { price: formatUzs(doctor.primaryPriceTiyin, params.locale) }),
    alternates: {
      canonical: `https://shifobook.uz/${params.locale}/doctors/${doctor.slug}`,
      languages: {
        uz: `/uz/doctors/${doctor.slug}`,
        ru: `/ru/doctors/${doctor.slug}`,
        en: `/en/doctors/${doctor.slug}`,
      },
    },
    openGraph: {
      type: 'profile',
      locale: params.locale === 'ru' ? 'ru_RU' : 'uz_UZ',
      images: [ogImageUrl],
    },
  };
}
```

- Titles ≤ 60 chars, descriptions ≤ 155, include price when fixed (`180 000 so'm`).
- URL structure: `/{locale}/doctors/{slug}`, `/{locale}/search?specialty=…&district=…`.
  Stable, lowercase, hyphenated slugs; no IDs in public URLs.
- Use `next-sitemap` or App Router `sitemap.ts`; include only public doctors/clinics/search category
  pages. Private routes are excluded and `noindex`.

## 3. JSON-LD (inject server-side, one script per type)

### Physician

```json
{
  "@context": "https://schema.org",
  "@type": "Physician",
  "name": "Dr. Aziz Karimov",
  "medicalSpecialty": "Dentistry",
  "url": "https://shifobook.uz/uz/doctors/aziz-karimov",
  "image": "https://shifobook.uz/og/doctors/aziz-karimov.jpg",
  "worksFor": { "@type": "MedicalClinic", "name": "Shifo Plus Clinic" },
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "…",
    "addressLocality": "Tashkent",
    "addressRegion": "Tashkent",
    "addressCountry": "UZ"
  },
  "aggregateRating": { "@type": "AggregateRating", "ratingValue": 4.9, "reviewCount": 42 }
}
```

### MedicalClinic

```json
{
  "@context": "https://schema.org",
  "@type": "MedicalClinic",
  "name": "Shifo Plus Clinic",
  "url": "https://shifobook.uz/uz/clinics/shifo-plus",
  "telephone": "+998712000000",
  "address": { "@type": "PostalAddress", "addressLocality": "Tashkent", "addressCountry": "UZ" },
  "geo": { "@type": "GeoCoordinates", "latitude": 41.2995, "longitude": 69.2401 },
  "openingHoursSpecification": [
    {
      "@type": "OpeningHoursSpecification",
      "dayOfWeek": ["Monday", "Tuesday"],
      "opens": "09:00",
      "closes": "17:00"
    }
  ],
  "priceRange": "100 000–500 000 UZS"
}
```

### MedicalProcedure / Offer

```json
{
  "@context": "https://schema.org",
  "@type": "MedicalProcedure",
  "name": "Initial dental consultation",
  "provider": { "@type": "Physician", "name": "Dr. Aziz Karimov" },
  "offers": {
    "@type": "Offer",
    "price": 150000,
    "priceCurrency": "UZS",
    "availability": "https://schema.org/InStock"
  }
}
```

- `price` in schema is **UZS integer**, not tiyin. It must equal the visible fixed price.
- Add `BreadcrumbList` on search/doctor/clinic pages.
- Rating markup only when real verified reviews exist; never fabricate `aggregateRating`.
- Do not emit `MedicalWebPage` for private booking/lab pages.

## 4. Crawl & indexation

- `robots.ts`: allow public home/search/doctor/clinic; `disallow: ['/uz/book', '/ru/book', '/uz/bookings', '/uz/labs', '/uz/profile', '/api/']` and equivalents for all locales.
- Auth pages and portal (`clinic.shifobook.uz`) `noindex, nofollow`.
- Canonical host `https://shifobook.uz`; redirect `www` and http.
- Hreflang reciprocity is mandatory; `x-default` → `uz`.
- Image alt text localized: `{doctor} — {specialty} in {district}`.
- Page speed: SSR/ISR doctor pages, optimized images (`next/image`), no blocking third-party scripts
  on public pages.

## 5. Quality checklist

1. Every doctor/clinic page has valid JSON-LD (test with Schema Markup Validator).
2. `uz`, `ru`, `en` metadata complete; no mixed-language titles.
3. Canonical and hreflang self-consistent.
4. Fixed UZS price visible and matches `Offer.price`.
5. Private routes `noindex` and absent from sitemap.
6. No ad pixels anywhere; analytics events contain no PHI (see analytics-funnel-skill).
