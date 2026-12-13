'use client';

import { Search } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import {
  TASHKENT_DISTRICTS,
  getSpecialtyName,
  type SupportedLocale,
} from '@shifobook/shared';
import { SPECIALTIES } from '@shifobook/shared';
import { useRouter } from '@/i18n/navigation';
import { Button, Input, Select } from '@/components/ui';
import { track } from '@/lib/analytics';

export function HomeSearch() {
  const t = useTranslations('Home');
  const common = useTranslations('Common');
  const searchT = useTranslations('Search');
  const locale = useLocale() as SupportedLocale;
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [district, setDistrict] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) {
      params.set('q', query.trim());
    }
    if (specialty) {
      params.set('specialty', specialty);
    }
    if (district) {
      params.set('district', district);
    }
    track('search_executed', {
      query_length: query.trim().length,
      specialty_slug: specialty || null,
      district_slug: district || null,
      sort: 'nearest',
      locale,
    });
    router.push(`/search${params.size ? `?${params.toString()}` : ''}`);
  };

  return (
    <form
      onSubmit={submit}
      className="grid gap-2 rounded-2xl border border-line bg-surface/95 p-2 shadow-lg shadow-brand/5 backdrop-blur md:grid-cols-[1.4fr_1fr_1fr_auto]"
    >
      <label className="relative">
        <span className="sr-only">{t('searchPlaceholder')}</span>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('searchPlaceholder')}
          className="border-transparent bg-subtle/60 pl-9 shadow-none focus:bg-surface"
          maxLength={120}
        />
      </label>
      <label>
        <span className="sr-only">{searchT('specialty')}</span>
        <Select
          value={specialty}
          onChange={(event) => setSpecialty(event.target.value)}
          className="border-transparent bg-subtle/60 shadow-none focus:bg-surface"
        >
          <option value="">{searchT('specialty')}</option>
          {SPECIALTIES.map((item) => (
            <option key={item.slug} value={item.slug}>
              {getSpecialtyName(item.slug, locale)}
            </option>
          ))}
        </Select>
      </label>
      <label>
        <span className="sr-only">{searchT('district')}</span>
        <Select
          value={district}
          onChange={(event) => setDistrict(event.target.value)}
          className="border-transparent bg-subtle/60 shadow-none focus:bg-surface"
        >
          <option value="">{searchT('district')}</option>
          {TASHKENT_DISTRICTS.map((item) => (
            <option key={item.slug} value={item.slug}>
              {item[locale]}
            </option>
          ))}
        </Select>
      </label>
      <Button type="submit" size="lg" className="md:px-6">
        <Search className="h-4 w-4" aria-hidden />
        <span className="hidden sm:inline">{common('search')}</span>
      </Button>
    </form>
  );
}
