'use client';

import { useLocale, useTranslations } from 'next-intl';
import { tashkentDateKey, type DoctorSlot } from '@shifobook/shared';
import { useRouter } from '@/i18n/navigation';
import { track } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { addDaysToDateKey, dayNumber, monthShort, weekdayShort } from '@/lib/format';
import { hapticImpact } from '@/lib/haptics';

interface SlotPillsProps {
  slots: DoctorSlot[];
  doctorId: string;
  serviceId: string;
  specialtySlug: string;
  clinicId: string;
  className?: string;
  max?: number;
}

export function SlotPills({
  slots,
  doctorId,
  serviceId,
  specialtySlug,
  clinicId,
  className,
  max = 6,
}: SlotPillsProps) {
  const t = useTranslations('Common');
  const locale = useLocale();
  const router = useRouter();

  const available = slots.slice(0, max);
  if (available.length === 0) {
    return null;
  }

  const today = tashkentDateKey(new Date());
  const tomorrow = addDaysToDateKey(today, 1);

  const groups = new Map<string, DoctorSlot[]>();
  available.forEach((slot) => {
    const date = tashkentDateKey(slot.startAt);
    const bucket = groups.get(date);
    if (bucket) {
      bucket.push(slot);
    } else {
      groups.set(date, [slot]);
    }
  });

  const select = (slot: DoctorSlot, position: number, date: string) => {
    if (!serviceId) {
      router.push(`/doctors/${doctorId}`);
      return;
    }
    track('slot_tapped', {
      doctor_id: doctorId,
      specialty_slug: specialtySlug,
      clinic_id: clinicId,
      slot_date: date,
      slot_time: slot.displayTime,
      slot_position: position,
    });
    hapticImpact('light');
    const query = new URLSearchParams({
      doctorId,
      serviceId,
      slotStartAt: slot.startAt,
    });
    router.push(`/book?${query.toString()}`);
  };

  return (
    <div className={cn('space-y-2', className)}>
      {[...groups.entries()].map(([date, daySlots]) => {
        const label =
          date === today
            ? t('today')
            : date === tomorrow
              ? t('tomorrow')
              : `${weekdayShort(date, locale)} ${dayNumber(date)} ${monthShort(date, locale)}`;
        return (
          <div key={date} className="flex flex-wrap items-center gap-1.5">
            <span className="w-full text-[10px] font-semibold uppercase tracking-wide text-muted">
              {label}
            </span>
            {daySlots.map((slot, index) => (
              <button
                key={slot.startAt}
                type="button"
                disabled={!slot.available}
                onClick={() => select(slot, index, date)}
                className={cn(
                  'min-h-10 rounded-full border px-3 text-xs font-semibold tabular-nums transition-colors duration-150 ease-out active:scale-[0.98]',
                  slot.available
                    ? 'border-line bg-surface text-ink hover:border-brand hover:bg-brand/5 hover:text-brand'
                    : 'cursor-not-allowed border-line bg-subtle text-muted/60 line-through',
                )}
              >
                {slot.displayTime}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
