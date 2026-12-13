'use client';

import {
  CalendarDays,
  CalendarX2,
  CheckCircle2,
  Clock3,
  MapPin,
  RefreshCw,
  RotateCcw,
  Stethoscope,
  X,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import {
  isWithinFreeCancellationWindow,
  tashkentDateKey,
  type AppointmentDto,
  type DoctorSlot,
} from '@shifobook/shared';
import { AuthPanel } from '@/components/auth-panel';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import {
  addDaysToDateKey,
  dayNumber,
  isTerminalStatus,
  money,
  monthShort,
  statusTone,
  weekdayShort,
} from '@/lib/format';

type Tab = 'upcoming' | 'past';

export default function BookingsPage() {
  const t = useTranslations('Bookings');
  const common = useTranslations('Common');
  const errors = useTranslations('Errors');
  const { ready, user } = useAuth();

  const [tab, setTab] = useState<Tab>('upcoming');
  const [upcoming, setUpcoming] = useState<AppointmentDto[]>([]);
  const [past, setPast] = useState<AppointmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [cancelTarget, setCancelTarget] = useState<AppointmentDto | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<AppointmentDto | null>(null);

  const messageFor = useCallback(
    (caught: unknown): string => {
      if (caught instanceof ApiError) {
        if (caught.code === 'NETWORK') return errors('NETWORK');
        if (errors.has(caught.code)) return errors(caught.code);
      }
      return errors('generic');
    },
    [errors],
  );

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .listAppointments()
      .then((response) => {
        if (!cancelled) {
          setUpcoming(response.upcoming);
          setPast(response.past);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(messageFor(caught));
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
  }, [user, refreshKey, messageFor]);

  const refresh = () => {
    setRefreshKey((value) => value + 1);
    setNotice(null);
  };

  const confirmCancel = async () => {
    if (!cancelTarget) {
      return;
    }
    setCancelBusy(true);
    try {
      const result = await api.cancelAppointment(
        cancelTarget.id,
        cancelReason.trim() || undefined,
      );
      setCancelTarget(null);
      setCancelReason('');
      setNotice(result.refunded ? `${t('cancelSuccess')} ${t('refundNote')}` : t('cancelSuccess'));
      refresh();
    } catch (caught) {
      setError(messageFor(caught));
      setCancelTarget(null);
    } finally {
      setCancelBusy(false);
    }
  };

  if (!ready) {
    return (
      <div className="mx-auto max-w-4xl space-y-3 px-4 py-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-6">
        <h1 className="font-display text-2xl font-extrabold text-ink">{t('title')}</h1>
        <p className="mt-1 text-xs text-muted">{t('loginRequired')}</p>
        <div className="mt-4">
          <AuthPanel title={t('title')} text={t('loginRequired')} />
        </div>
      </div>
    );
  }

  const items = tab === 'upcoming' ? upcoming : past;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-ink md:text-3xl">{t('title')}</h1>
          <p className="mt-1 text-xs text-muted">{t('subtitle')}</p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden />
          {t('refresh')}
        </Button>
      </div>

      <div className="mt-4 inline-flex rounded-xl border border-line bg-surface p-1">
        {(['upcoming', 'past'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={cn(
              'min-h-9 rounded-lg px-4 text-xs font-semibold transition-colors',
              tab === item ? 'bg-brand text-brand-foreground' : 'text-muted hover:text-ink',
            )}
            aria-pressed={tab === item}
          >
            {t(item)}
            <span className="ml-1.5 tabular-nums opacity-80">
              {item === 'upcoming' ? upcoming.length : past.length}
            </span>
          </button>
        ))}
      </div>

      {notice ? (
        <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-success/10 px-3 py-2 text-xs font-medium text-success">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-4 space-y-3">
        {loading ? (
          <>
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
          </>
        ) : items.length === 0 ? (
          <EmptyState
            icon={
              tab === 'upcoming' ? (
                <CalendarDays className="h-8 w-8" aria-hidden />
              ) : (
                <CalendarX2 className="h-8 w-8" aria-hidden />
              )
            }
            title={tab === 'upcoming' ? t('noUpcoming') : t('noPast')}
            text={tab === 'upcoming' ? t('noUpcomingText') : undefined}
            action={
              tab === 'upcoming' ? (
                <Link href="/search" className="text-xs font-semibold text-brand hover:underline">
                  {t('findDoctor')}
                </Link>
              ) : undefined
            }
          />
        ) : (
          items.map((appointment) => (
            <AppointmentCard
              key={appointment.id}
              appointment={appointment}
              onCancel={() => setCancelTarget(appointment)}
              onReschedule={() => setRescheduleTarget(appointment)}
            />
          ))
        )}
      </div>

      <p className="mt-5 text-center text-[11px] text-muted">{t('policy')}</p>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => {
          setCancelTarget(null);
          setCancelReason('');
        }}
        title={t('cancel')}
        footer={
          <>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                setCancelTarget(null);
                setCancelReason('');
              }}
            >
              {common('close')}
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              loading={cancelBusy}
              onClick={() => void confirmCancel()}
            >
              {t('cancel')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">{t('cancelConfirm')}</p>
        {cancelTarget?.paymentStatus === 'PAID' ? (
          <p className="mt-2 rounded-xl bg-success/10 px-3 py-2 text-xs font-medium text-success">
            {t('refundNote')}
          </p>
        ) : null}
        <Field label={t('cancelReason')} htmlFor="cancel-reason" className="mt-3">
          <Textarea
            id="cancel-reason"
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            placeholder={t('cancelReasonPlaceholder')}
            maxLength={500}
          />
        </Field>
      </Modal>

      <RescheduleModal
        appointment={rescheduleTarget}
        onClose={() => setRescheduleTarget(null)}
        onSuccess={() => {
          setRescheduleTarget(null);
          setNotice(t('rescheduleSuccess'));
          refresh();
        }}
      />
    </div>
  );
}

function AppointmentCard({
  appointment,
  onCancel,
  onReschedule,
}: {
  appointment: AppointmentDto;
  onCancel: () => void;
  onReschedule: () => void;
}) {
  const t = useTranslations('Bookings');
  const statusT = useTranslations('Status');
  const paymentT = useTranslations('Payment');
  const common = useTranslations('Common');
  const locale = useLocale();

  const terminal = isTerminalStatus(appointment.status);
  const canReschedule =
    !terminal &&
    appointment.status !== 'COMPLETED' &&
    isWithinFreeCancellationWindow(appointment.slotStartAt);
  const canCancel = !terminal && appointment.status !== 'COMPLETED';

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand/10 text-brand">
            <CalendarDays className="h-6 w-6" aria-hidden />
          </div>
          <div>
            <p className="font-display text-base font-bold text-ink">{appointment.displayDate}</p>
            <p className="text-sm font-semibold tabular-nums text-brand">{appointment.displayTime}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={statusTone(appointment.status)}>{statusT(appointment.status)}</Badge>
          <Badge tone={appointment.paymentStatus === 'PAID' ? 'success' : 'neutral'}>
            {paymentT(appointment.paymentStatus)}
          </Badge>
        </div>
      </div>

      <div className="grid gap-1.5 text-xs text-muted">
        <p className="flex items-center gap-1.5 font-semibold text-ink">
          <Stethoscope className="h-3.5 w-3.5 text-brand" aria-hidden />
          {appointment.doctorName}
          <span className="font-normal text-muted">
            · {appointment.serviceName[locale === 'ru' ? 'ru' : 'uz']}
          </span>
        </p>
        <p className="flex items-start gap-1.5">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {appointment.clinicName[locale === 'ru' ? 'ru' : 'uz']} ·{' '}
          {appointment.branchAddress[locale === 'ru' ? 'ru' : 'uz']}
        </p>
        <p className="flex items-center gap-1.5">
          <Clock3 className="h-3.5 w-3.5" aria-hidden />
          {common('perVisit')} ·{' '}
          <span className="font-semibold tabular-nums text-ink">
            {money(appointment.priceTiyin, locale)}
          </span>
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <p className="text-[11px] text-muted">
          {t('bookingCode')}:{' '}
          <span className="font-bold tabular-nums text-ink">{appointment.bookingCode}</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {canReschedule ? (
            <Button size="sm" variant="outline" onClick={onReschedule}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              {t('reschedule')}
            </Button>
          ) : null}
          {canCancel ? (
            <Button size="sm" variant="ghost" onClick={onCancel} className="text-danger">
              <X className="h-3.5 w-3.5" aria-hidden />
              {t('cancel')}
            </Button>
          ) : null}
        </div>
      </div>

      {appointment.status === 'PENDING_PAYMENT' ? (
        <p className="rounded-xl bg-warning/10 px-3 py-2 text-[11px] font-medium text-warning">
          {t('unpaidWarning')}
        </p>
      ) : null}
    </Card>
  );
}

function RescheduleModal({
  appointment,
  onClose,
  onSuccess,
}: {
  appointment: AppointmentDto | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const t = useTranslations('Bookings');
  const common = useTranslations('Common');
  const errors = useTranslations('Errors');
  const locale = useLocale();
  const today = tashkentDateKey(new Date());
  const dates = Array.from({ length: 7 }, (_, index) => addDaysToDateKey(today, index));
  const [date, setDate] = useState(today);
  const [slots, setSlots] = useState<DoctorSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!appointment) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSlots([]);
    api
      .getDoctorSlots(appointment.doctorId, date)
      .then((response) => {
        if (!cancelled) {
          setSlots(response.slots.filter((slot) => slot.available));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(errors('generic'));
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
  }, [appointment, date, errors]);

  const move = async (slot: DoctorSlot) => {
    if (!appointment) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.rescheduleAppointment(appointment.id, slot.startAt);
      onSuccess();
    } catch (caught) {
      setError(
        caught instanceof ApiError && errors.has(caught.code)
          ? errors(caught.code)
          : errors('generic'),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(appointment)}
      onClose={onClose}
      title={t('rescheduleTitle')}
      footer={
        <Button variant="outline" className="flex-1" onClick={onClose}>
          {common('close')}
        </Button>
      }
    >
      <p className="text-xs text-muted">{t('rescheduleHint')}</p>

      <div className="no-scrollbar -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {dates.map((item) => {
          const active = item === date;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setDate(item)}
              className={cn(
                'flex min-h-14 min-w-14 flex-col items-center justify-center rounded-xl border px-2 text-center',
                active
                  ? 'border-brand bg-brand text-brand-foreground'
                  : 'border-line bg-surface text-muted hover:border-brand/50',
              )}
              aria-pressed={active}
            >
              <span className="text-[10px] font-semibold uppercase">
                {weekdayShort(item, locale)}
              </span>
              <span className="text-lg font-bold tabular-nums leading-tight">{dayNumber(item)}</span>
              <span className="text-[9px] uppercase">{monthShort(item, locale)}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-11" />
          ))}
        </div>
      ) : slots.length > 0 ? (
        <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {slots.map((slot) => (
            <button
              key={slot.startAt}
              type="button"
              disabled={busy}
              onClick={() => void move(slot)}
              className="min-h-11 rounded-xl border border-line bg-surface text-xs font-semibold tabular-nums text-ink hover:border-brand hover:bg-brand/5 hover:text-brand disabled:opacity-60"
            >
              {slot.displayTime}
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-line bg-subtle/50 p-4 text-center text-xs text-muted">
          {common('empty')}
        </p>
      )}

      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
