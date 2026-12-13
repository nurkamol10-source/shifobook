'use client';

import { Filter, RotateCcw, Search } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import {
  SPECIALTIES,
  TASHKENT_DISTRICTS,
  TASHKENT_METRO_LINES,
  getSpecialtyName,
  type SupportedLocale,
} from '@shifobook/shared';
import { useRouter } from '@/i18n/navigation';
import { Button, Card, Field, Input, Select } from '@/components/ui';
import { track } from '@/lib/analytics';

export interface SearchFilters {
  q: string;
  specialty: string;
  district: string;
  metro: string;
  date: string;
  maxPrice: string;
  sort: string;
  availableToday: boolean;
}

export function SearchControls({
  initial,
  resultCount,
}: {
  initial: SearchFilters;
  resultCount: number;
}) {
  const t = useTranslations('Search');
  const common = useTranslations('Common');
  const locale = useLocale() as SupportedLocale;
  const router = useRouter();
  const [filters, setFilters] = useState<SearchFilters>(initial);

  const update = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (filters.q.trim()) params.set('q', filters.q.trim());
    if (filters.specialty) params.set('specialty', filters.specialty);
    if (filters.district) params.set('district', filters.district);
    if (filters.metro) params.set('metro', filters.metro);
    if (filters.date) params.set('date', filters.date);
    if (filters.maxPrice) params.set('maxPrice', filters.maxPrice);
    if (filters.sort) params.set('sort', filters.sort);
    if (filters.availableToday) params.set('availableToday', 'true');

    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    track('search_executed', {
      query_length: filters.q.trim().length,
      specialty_slug: filters.specialty || null,
      district_slug: filters.district || null,
      metro_slug: filters.metro || null,
      date_bucket: !filters.date
        ? null
        : filters.date === today
          ? 'today'
          : filters.date === tomorrow
            ? 'tomorrow'
            : 'later',
      result_count: resultCount,
      sort: filters.sort,
      locale,
    });
    router.push(`/search${params.size ? `?${params.toString()}` : ''}`);
  };

  return (
    <Card className="p-3 md:p-4">
      <form onSubmit={submit} className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
            <Filter className="h-3.5 w-3.5" aria-hidden />
            {t('filters')}
          </p>
          <button
            type="button"
            onClick={() => {
              const empty: SearchFilters = {
                q: '',
                specialty: '',
                district: '',
                metro: '',
                date: '',
                maxPrice: '',
                sort: 'nearest',
                availableToday: false,
              };
              setFilters(empty);
              router.push('/search');
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-brand"
          >
            <RotateCcw className="h-3 w-3" aria-hidden />
            {t('clearFilters')}
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={common('search')} htmlFor="search-q" className="sm:col-span-2">
            <Input
              id="search-q"
              value={filters.q}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) => update('q', event.target.value)}
              placeholder={t('searchPlaceholder')}
              maxLength={120}
            />
          </Field>
          <Field label={t('specialty')} htmlFor="search-specialty">
            <Select
              id="search-specialty"
              value={filters.specialty}
              onChange={(event) => update('specialty', event.target.value)}
            >
              <option value="">{common('all')}</option>
              {SPECIALTIES.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {getSpecialtyName(item.slug, locale)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('district')} htmlFor="search-district">
            <Select
              id="search-district"
              value={filters.district}
              onChange={(event) => update('district', event.target.value)}
            >
              <option value="">{common('all')}</option>
              {TASHKENT_DISTRICTS.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item[locale]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('metro')} htmlFor="search-metro">
            <Select
              id="search-metro"
              value={filters.metro}
              onChange={(event: React.ChangeEvent<HTMLSelectElement>) => update('metro', event.target.value)}
            >
              <option value="">{common('all')}</option>
              {TASHKENT_METRO_LINES.map((line) => (
                <optgroup key={line.slug} label={line.name[locale]}>
                  {line.stations.map((station) => (
                    <option key={station.slug} value={station.slug}>
                      {station[locale]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label={t('date')} htmlFor="search-date">
            <Input
              id="search-date"
              type="date"
              value={filters.date}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) => update('date', event.target.value)}
            />
          </Field>
          <Field label={t('maxPrice')} htmlFor="search-price">
            <Input
              id="search-price"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              placeholder="500000"
              value={filters.maxPrice}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) => update('maxPrice', event.target.value)}
            />
          </Field>
          <Field label={t('sort')} htmlFor="search-sort">
            <Select
              id="search-sort"
              value={filters.sort}
              onChange={(event: React.ChangeEvent<HTMLSelectElement>) => update('sort', event.target.value)}
            >
              <option value="nearest">{t('sortNearest')}</option>
              <option value="cheapest">{t('sortCheapest')}</option>
              <option value="rating">{t('sortRating')}</option>
            </Select>
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-xs font-semibold text-ink">
            <input
              type="checkbox"
              checked={filters.availableToday}
              onChange={(event) => update('availableToday', event.target.checked)}
              className="h-4 w-4 accent-[var(--brand-primary)]"
            />
            {t('availableToday')}
          </label>
          <Button type="submit">
            <Search className="h-4 w-4" aria-hidden />
            {t('applyFilters')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
