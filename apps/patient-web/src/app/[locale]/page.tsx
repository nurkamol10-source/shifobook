import {
  BadgeCheck,
  Stethoscope,
} from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { DoctorSearchResponse, SupportedLocale } from '@shifobook/shared';
import { getHomeSpecialties, getSpecialtyName } from '@shifobook/shared';
import { Link } from '@/i18n/navigation';
import { DoctorCard } from '@/components/doctor-card';
import { Card, EmptyState } from '@/components/ui';
import { fetchPublic } from '@/lib/api';
import { SITE_URL } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Meta' });
  const languages = {
    uz: `${SITE_URL}/uz`,
    ru: `${SITE_URL}/ru`,
    en: `${SITE_URL}/en`,
    'x-default': `${SITE_URL}/uz`,
  };
  return {
    title: t('homeTitle'),
    description: t('homeDescription'),
    alternates: {
      canonical: `${SITE_URL}/${locale}`,
      languages,
    },
    openGraph: {
      title: t('homeTitle'),
      description: t('homeDescription'),
      url: `${SITE_URL}/${locale}`,
      locale: locale === 'ru' ? 'ru_RU' : locale === 'en' ? 'en_GB' : 'uz_UZ',
    },
  };
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Home');
  const specialties = getHomeSpecialties();
  const supported = locale as SupportedLocale;
  const earliest = await fetchPublic<DoctorSearchResponse>(
    '/doctors/search?availableToday=true&limit=6&sort=nearest',
  );

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'MedicalClinic',
    name: 'ShifoBook',
    url: SITE_URL,
    inLanguage: locale,
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_URL}/og-default.svg`,
    },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'phone',
        availableLanguage: ['uz', 'ru', 'en'],
      },
    ],
    serviceArea: { '@type': 'City', name: 'Tashkent' },
  };

  // Doctor schema.org entries
  const doctorItems = earliest?.items
    ? earliest.items.map((doctor) => ({
        '@type': 'Physician',
        name: doctor.fullName,
        url: `${SITE_URL}/doctors/${doctor.id}`,
        specialty: doctor.specialtyName[supported],
        image: doctor.avatarUrl
          ? { '@type': 'ImageObject', url: doctor.avatarUrl }
          : undefined,
      }))
    : [];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Schema.org Doctor entries */}
      {doctorItems.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@type': 'ItemList', itemListType: 'MedicalService', item: doctorItems }) }}
        />
      )}

      <section className="py-12">
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl font-bold text-primary sm:text-4xl mb-4">
            {t('title')}
          </h1>
          <p className="text-base text-secondary leading-relaxed mb-8">
            {t('subtitle')}
          </p>

          <div className="grid gap-6 pt-8">
            {specialties.map((specialty) => (
              <Link
                key={specialty.slug}
                href={`/search?specialty=${specialty.slug}`}
                className="group flex items-center gap-3 rounded-xl bg-white border border-slate-200 p-4 hover:border-primary transition-colors hover:shadow-md pointer-events-contain">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2L15 5l4 4-5.5 5.5L19 19l4.5-4.5L5 19l-4.5 4.5L1 5l5.5-5.5L7 2z"/>
                </svg>
                <span className="font-display font-medium text-primary">
                  {getSpecialtyName(specialty.slug, supported)}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-xl font-bold text-primary mb-3">
            {t('categoriesTitle')}
          </h2>
          <p className="text-secondary text-sm">
            {t('categoriesSubtitle')}
          </p>

          <div className="grid gap-6 pt-4">
            {specialties.map((specialty) => (
              <Link
                key={specialty.slug}
                href={`/search?specialty=${specialty.slug}`}
                className="group flex items-center gap-3 rounded-xl bg-white border border-slate-200 p-4 hover:border-primary transition-colors hover:shadow-md pointer-events-contain">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2L15 5l4 4-5.5 5.5L19 19l4.5-4.5L5 19l-4.5 4.5L1 5l5.5-5.5L7 2z"/>
                </svg>
                <span className="font-display font-medium text-primary">
                  {getSpecialtyName(specialty.slug, supported)}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-xl font-bold text-primary mb-3">
            {t('earliestTitle')}
          </h2>
          <p className="text-secondary text-sm">
            {t('earliestSubtitle')}
          </p>

          {earliest && earliest.items.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {earliest.items.map((doctor) => (
                <DoctorCard key={doctor.id} doctor={doctor} />
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <EmptyState
                icon={<Stethoscope className="h-8 w-8 text-slate-400" aria-hidden />}
                title={t('noEarliest')}
                action={
                  <a
                    href="/search"
                    className="inline-block rounded-xl bg-primary text-primary-foreground px-4 py-2 font-medium transition-colors">
                    {t('ctaSearch')}
                  </a>
                }
              />
            </div>
          )}
        </div>
      </section>

      <section className="py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-xl font-bold text-primary mb-3">
            {t('howTitle')}
          </h2>
          <p className="text-secondary text-sm">
            {t('howSubtitle')}
          </p>

          <div className="grid gap-6 md:grid-cols-3">
            {[

              { title: t('howStep1Title'), text: t('howStep1Text') },

              { title: t('howStep2Title'), text: t('howStep2Text') },

              { title: t('howStep3Title'), text: t('howStep3Text') },

            ].map((step, index) => (
              <Card
                key={step.title}
                className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm shadow-inner hover:shadow-md transition">
                <span className="absolute -right-2 -top-2 font-display text-5xl font-extrabold text-primary/10">
                  {index + 1}
                </span>
                <h3 className="relative text-sm font-bold text-primary">{step.title}</h3>
                <p className="relative mt-2 text-sm leading-relaxed text-secondary">{step.text}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-xl font-bold text-primary mb-3">
            {t('trustTitle')}
          </h2>

          <div className="grid gap-6 md:grid-cols-3">
            <Card className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm shadow-inner hover:shadow-md transition">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <BadgeCheck className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-primary">{t('trustVerified')}</p>
                <p className="text-xs text-secondary">{t('trustVerifiedText')}</p>
              </div>
            </Card>

            <Card className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm shadow-inner hover:shadow-md transition">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2L15 5l4 4-5.5 5.5L19 19l4.5-4.5L5 19l-4.5 4.5L1 5l5.5-5.5L7 2z"/>
                </svg>
              </span>
              <div>
                <p className="text-sm font-semibold text-primary">{t('trustPrice')}</p>
                <p className="text-xs text-secondary">{t('trustPriceText')}</p>
              </div>
            </Card>

            <Card className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm shadow-inner hover:shadow-md transition">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/10 text-warning">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2L15 5l4 4-5.5 5.5L19 19l4.5-4.5L5 19l-4.5 4.5L1 5l5.5-5.5L7 2z"/>
                </svg>
              </span>
              <div>
                <p className="text-sm font-semibold text-primary">{t('trustReminder')}</p>
                <p className="text-xs text-secondary">{t('trustReminderText')}</p>
              </div>
            </Card>
          </div>
        </div>
      </section>
    </>
  );
}