'use client';

import { BadgeCheck, Clock, MapPin, Star } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { DoctorSearchCard } from '@shifobook/shared';
import {
  getDistrictName,
  getMetroStation,
  type SupportedLocale,
  type TashkentDistrictSlug,
} from '@shifobook/shared';
import { Link } from '@/i18n/navigation';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { SlotPills } from '@/components/slot-pills';
import { Badge, Card } from '@/components/ui';
import { money } from '@/lib/format';
import { SpecialtyIcon } from '@/components/specialty-icon';

export function DoctorCard({ doctor }: { doctor: DoctorSearchCard }) {
  const t = useTranslations('Common');
  const locale = useLocale();
  const supported = locale as SupportedLocale;
  const available = doctor.slots.filter((slot) => slot.available);

  return (
    <Card as="article" className="flex flex-col gap-3 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md hover:border-teal-500/40">
      <div className="flex gap-3">
        <Link href={`/doctors/${doctor.id}`} aria-label={doctor.fullName} className="shrink-0">
          <DoctorAvatar
            name={doctor.fullName}
            avatarUrl={doctor.avatarUrl}
            className="h-16 w-16 text-xl"
          />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <Link
                href={`/doctors/${doctor.id}`}
                className="font-display text-base font-bold leading-tight text-ink hover:text-brand"
              >
                {doctor.fullName}
              </Link>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-muted">
                <SpecialtyIcon slug={doctor.specialtySlug} className="h-3.5 w-3.5 text-brand" />
                {doctor.specialtyName[supported]}
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-0.5 tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-warning text-warning" aria-hidden />
                  {doctor.ratingAvg.toFixed(1)}
                </span>
                <span className="text-muted/70">({doctor.reviewCount})</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-semibold text-muted">{t('from')}</p>
              <p className="text-sm font-bold tabular-nums text-ink">
                {money(doctor.priceTiyin, locale)}
              </p>
            </div>
          </div>

          <p className="mt-1 flex items-center gap-1 text-xs text-muted">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">
              {doctor.clinicName[supported]} · {getDistrictName(doctor.branch.district as TashkentDistrictSlug, supported)}
            </span>
          </p>
          {doctor.branch.metroStation ? (
            <p className="mt-0.5 text-[11px] text-muted">
              {getMetroStation(doctor.branch.metroStation)?.[supported] ?? doctor.branch.metroStation}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="brand">
          <BadgeCheck className="h-3 w-3" aria-hidden />
          {t('verified')}
        </Badge>
        <Badge tone="neutral">
          <Clock className="h-3 w-3" aria-hidden />
          {t('years', { count: doctor.experienceYears })}
        </Badge>
        {available.length > 0 ? (
          <span className="text-[11px] font-medium text-success">
            {t('today')} · {available.length}
          </span>
        ) : null}
      </div>

      <SlotPills
        slots={doctor.slots}
        doctorId={doctor.id}
        serviceId={doctor.primaryServiceId}
        specialtySlug={doctor.specialtySlug}
        clinicId={doctor.clinicId}
        max={8}
      />
    </Card>
  );
}
