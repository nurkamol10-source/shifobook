'use client';

import { Clock3, RefreshCw } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { DoctorDetail, DoctorSlot, DoctorSlotsResponse } from '@shifobook/shared';
import { tashkentDateKey } from '@shifobook/shared';
import { useRouter } from '@/i18n/navigation';
import { useAuth } from '@/lib/auth';
import { track } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { dayNumber, money, upcomingDateKeys, weekdayShort, monthShort } from '@/lib/format';
import { hapticImpact } from '@/lib/haptics';
import { api, ApiError } from '@/lib/api';
import { Card, Select } from '@/components/ui';

export function DoctorBookingPanel({
  doctor,
  initialSlots,
}: {
  doctor: DoctorDetail;
  initialSlots: DoctorSlotsResponse | null;
}) {
  const t = useTranslations('Doctor');
  const common = useTranslations('Common');
  const errors = useTranslations('Errors');
  const locale = useLocale();
  const router = useRouter();
  const { user } = useAuth();

  const dates = upcomingDateKeys(7);
  const primary =
    doctor.services.find((service) => service.isPrimary) ?? doctor.services[0] ?? null;
  const [serviceId, setServiceId] = useState(primary?.id ?? '');
  const [date, setDate] = useState(dates[0] ?? tashkentDateKey(new Date()));
  const [slots, setSlots] = useState<DoctorSlot[]>(initialSlots?.slots ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);

  const service = doctor.services.find((item) => item.id === serviceId) ?? primary;

  useEffect(() => {
    if (date === dates[0] && initialSlots) {
      setSlots(initialSlots.slots);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getDoctorSlots(doctor.id, date)
      .then((response) => {
        if (!cancelled) {
          setSlots(response.slots);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setSlots([]);
          setError(caught instanceof ApiError ? caught.message : errors('generic'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [date, doctor.id]);

  const selectSlot = (slot: DoctorSlot, position: number) => {
    if (!service) {
      return;
    }
    track('slot_tapped', {
      doctor_id: doctor.id,
      specialty_slug: doctor.specialtySlug,
      clinic_id: doctor.clinic.id,
      slot_date: date,
      slot_time: slot.displayTime,
      slot_position: position,
    });
    hapticImpact('light');
    const query = new URLSearchParams({
      doctorId: doctor.id,
      serviceId: service.id,
      slotStartAt: slot.startAt,
    });
    router.push(`/book?${query.toString()}`);
  };

  const joinWaitlist = async () => {
    if (!user) {
      router.push('/profile');
      return;
    }
    try {
      await api.joinWaitlist(doctor.id, date);
      setJoined(true);
    } catch {
      setError(errors('generic'));
    }
  };

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-ink">{t('bookNow')}</h2>
        <p className="mt-1 text-xs text-muted">{t('slotHint')}</p>
      </div>

      <label className="block space-y-1.5">
        <span className="text-xs font-semibold text-muted">{t('chooseService')}</span>
        <Select value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
          {doctor.services.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name[locale as 'uz' | 'ru']} · {money(item.priceTiyin, locale)} ·{' '}
              {common('min', { count: item.durationMin })}
            </option>
          ))}
        </Select>
      </label>

      <div>
        <p className="mb-2 text-xs font-semibold text-muted">{t('chooseDate')}</p>
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {dates.map((item) => {
            const active = item === date;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setDate(item)}
                className={cn(
                  'flex min-h-14 min-w-14 flex-col items-center justify-center rounded-xl border px-2 text-center transition-colors',
                  active
                    ? 'border-brand bg-brand text-brand-foreground'
                    : 'border-line bg-surface text-muted hover:border-brand/50 hover:text-brand',
                )}
                aria-pressed={active}
              >
                <span className="text-[10px] font-semibold uppercase">
                  {weekdayShort(item, locale)}
                </span>
                <span className="text-lg font-bold tabular-nums leading-tight">
                  {dayNumber(item)}
                </span>
                <span className="text-[9px] uppercase">{monthShort(item, locale)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-muted">
            {t('selectSlot')} · {service ? money(service.priceTiyin, locale) : ''}
          </p>
          {loading ? <RefreshCw className="h-3.5 w-3.5 animate-spin text-brand" aria-hidden /> : null}
        </div>

        {slots.length > 0 ? (
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {slots.map((slot, index) => (
              <button
                key={slot.startAt}
                type="button"
                disabled={!slot.available}
                onClick={() => selectSlot(slot, index)}
                className={cn(
                  'min-h-11 rounded-xl border text-xs font-semibold tabular-nums transition-colors',
                  slot.available
                    ? 'border-line bg-surface text-ink hover:border-brand hover:bg-brand/5 hover:text-brand'
                    : 'cursor-not-allowed border-line bg-subtle text-muted/50 line-through',
                )}
              >
                {slot.displayTime}
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-line bg-subtle/50 p-4 text-center">
            <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-muted">
              <Clock3 className="h-3.5 w-3.5" aria-hidden />
              {loading ? common('loading') : t('noSlots')}
            </p>
            <button
              type="button"
              onClick={() => void joinWaitlist()}
              disabled={joined}
              className="mt-2 text-xs font-semibold text-brand hover:underline disabled:text-success"
            >
              {joined ? t('waitlistDone') : t('waitlistInstead')}
            </button>
          </div>
        )}
        {error ? (
          <p role="alert" className="mt-2 text-xs font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>

    </Card>
  );
}
