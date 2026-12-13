'use client';

import { useLocale } from 'next-intl';
import { useEffect, useRef } from 'react';
import { track } from '@/lib/analytics';

export function SearchTracker({
  queryLength,
  specialty,
  district,
  metro,
  dateBucket,
  resultCount,
  sort,
}: {
  queryLength: number;
  specialty: string | null;
  district: string | null;
  metro: string | null;
  dateBucket: 'today' | 'tomorrow' | 'later' | null;
  resultCount: number;
  sort: string;
}) {
  const locale = useLocale();
  const tracked = useRef(false);

  useEffect(() => {
    if (tracked.current) {
      return;
    }
    tracked.current = true;
    track('search_executed', {
      query_length: queryLength,
      specialty_slug: specialty,
      district_slug: district,
      metro_slug: metro,
      date_bucket: dateBucket,
      result_count: resultCount,
      sort,
      locale,
    });
  }, [queryLength, specialty, district, metro, dateBucket, resultCount, sort, locale]);

  return null;
}
