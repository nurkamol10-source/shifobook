'use client';

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  WalletCards,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  formatUzPhone,
  normalizeUzPhone,
  type CreateAppointmentInput,
  type CreateAppointmentResponse,
  type DoctorDetail,
  type PaymentProvider,
  type VisitType,
} from '@shifobook/shared';
import { AuthPanel } from '@/components/auth-panel';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { HoldCountdown } from '@/components/hold-countdown';
import { Badge, Button, Card, Field, Input, Skeleton, Textarea } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { track } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { dateTimeLabel, money } from '@/lib/format';
import { hapticNotification } from '@/lib/haptics';

const PAYMENT_METHODS: Array<{
  value: Extract<PaymentProvider, 'AT_CLINIC' | 'PAYME' | 'CLICK'>;
  icon: typeof Building2;
}> = [
  { value: 'AT_CLINIC', icon: Building2 },
  { value: 'PAYME', icon: WalletCards },
  { value: 'CLICK', icon: CreditCard },
];

function toApiLanguage(locale: string): 'UZ' | 'RU' | 'EN' {
  return locale === 'ru' ? 'RU' : locale === 'en' ? 'EN' : 'UZ';
}

function BookingShell({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-3xl px-4 py-6">{children}</div>;
}

function BookingSkeleton() {
  return (
    <BookingShell>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-4 h-64 w-full" />
    </BookingShell>
  );
}

function BookCheckout() {
  const t = useTranslations('Booking');
  const common = useTranslations('Common');
  const errors = useTranslations('Errors');
  const locale = useLocale();
  const searchParams = useSearchParams();
  const { ready, user } = useAuth();

  const doctorId = searchParams.get('doctorId') ?? '';
  const serviceIdParam = searchParams.get('serviceId') ?? '';
  const slotStartAt = searchParams.get('slotStartAt') ?? '';

  const [doctor, setDoctor] = useState<DoctorDetail | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [step, setStep] = useState(1);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [visitType, setVisitType] = useState<VisitType>('IN_CLINIC');
  const [homeAddress, setHomeAddress] = useState('');
  const [paymentProvider, setPaymentProvider] =
    useState<Extract<PaymentProvider, 'AT_CLINIC' | 'PAYME' | 'CLICK'>>('AT_CLINIC');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateAppointmentResponse | null>(null);
  const [expired, setExpired] = useState(false);
  const checkoutTracked = useRef(false);

  useEffect(() => {
    if (!doctorId) {
      setLoadError(true);
      return;
    }
    let cancelled = false;
    api
      .getDoctor(doctorId)
      .then((response) => {
        if (!cancelled) {
          setDoctor(response);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [doctorId]);

  useEffect(() => {
    if (!user) {
      return;
    }
    setPatientName((current) => current || user.fullName);
    setPatientPhone((current) => current || formatUzPhone(user.phone));
  }, [user]);

  const service =
    doctor?.services.find((item) => item.id === serviceIdParam) ??
    doctor?.services.find((item) => item.isPrimary) ??
    doctor?.services[0] ??
    null;

  useEffect(() => {
    if (!user || !doctor || !service || !slotStartAt || checkoutTracked.current) {
      return;
    }
    checkoutTracked.current = true;
    track('checkout_started', {
      doctor_id: doctor.id,
      service_id: service.id,
      price_tiyin: service.priceTiyin,
      payment_methods_shown: PAYMENT_METHODS.length,
      visit_type: visitType,
      locale,
    });
    // Track once per checkout page load.
  }, [user, doctor?.id, service?.id, slotStartAt]);

  const errorMessage = (caught: unknown): string => {
    if (caught instanceof ApiError) {
      if (caught.code === 'SLOT_TAKEN') {
        return t('errorSlotTaken');
      }
      if (caught.code === 'NETWORK') {
        return errors('NETWORK');
      }
      if (errors.has(caught.code)) {
        return errors(caught.code);
      }
    }
    return t('errorGeneric');
  };

  const goTo = (next: number) => {
    setError(null);
    setStep(next);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const continueFromDetails = () => {
    setError(null);
    if (patientName.trim().length < 2) {
      setError(common('required'));
      return;
    }
    if (!normalizeUzPhone(patientPhone)) {
      setError(errors('INVALID_UZ_PHONE'));
      return;
    }
    if (visitType === 'HOME_VISIT' && homeAddress.trim().length < 5) {
      setError(common('required'));
      return;
    }
    goTo(2);
  };

  const choosePayment = (method: (typeof PAYMENT_METHODS)[number]['value']) => {
    setPaymentProvider(method);
    if (doctor && service) {
      track('payment_method_selected', {
        payment_method: method,
        price_tiyin: service.priceTiyin,
        is_bnpl_eligible: false,
        is_corporate_wallet: false,
        visit_type: visitType,
      });
    }
  };

  const confirm = async () => {
    if (!doctor || !service || !slotStartAt) {
      setError(t('missingSlot'));
      return;
    }
    const normalizedPhone = normalizeUzPhone(patientPhone);
    if (!normalizedPhone) {
      setStep(1);
      setError(errors('INVALID_UZ_PHONE'));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload: CreateAppointmentInput = {
        doctorId: doctor.id,
        serviceId: service.id,
        slotStartAt,
        patientName: patientName.trim(),
        patientPhone: normalizedPhone,
        visitType,
        paymentProvider,
        language: toApiLanguage(locale),
        acquisitionSource: 'MARKETPLACE',
        ...(visitType === 'HOME_VISIT' ? { homeAddress: homeAddress.trim() } : {}),
      };
      const response = await api.createAppointment(payload);
      setResult(response);
      setExpired(false);
      track('booking_confirmed', {
        appointment_id: response.appointment.id,
        doctor_id: doctor.id,
        clinic_id: doctor.clinic.id,
        status: response.appointment.status,
        payment_method: paymentProvider,
        price_tiyin: response.appointment.priceTiyin,
        lead_time_hours: Math.max(
          0,
          Math.round((new Date(response.appointment.slotStartAt).getTime() - Date.now()) / 3_600_000),
        ),
      });
      hapticNotification('success');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (caught) {
      setError(errorMessage(caught));
      hapticNotification('error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <BookingShell>
        <Card className="space-y-3 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-warning" aria-hidden />
          <p className="text-sm font-semibold text-ink">{t('missingSlot')}</p>
          <Link href="/search" className="inline-flex text-xs font-semibold text-brand hover:underline">
            {common('back')}
          </Link>
        </Card>
      </BookingShell>
    );
  }

  if (!doctor || !ready) {
    return <BookingSkeleton />;
  }

  if (!user) {
    return (
      <BookingShell>
        <div className="mb-4">
          <h1 className="font-display text-2xl font-extrabold text-ink">{t('title')}</h1>
          <p className="mt-1 text-xs text-muted">{t('loginHint')}</p>
        </div>
        <AuthPanel title={t('loginRequired')} text={t('loginHint')} />
        <SlotSummary doctor={doctor} service={service} slotStartAt={slotStartAt} />
      </BookingShell>
    );
  }

  if (!service || !slotStartAt) {
    return (
      <BookingShell>
        <Card className="space-y-3 text-center">
          <CalendarClock className="mx-auto h-8 w-8 text-brand" aria-hidden />
          <p className="text-sm font-semibold text-ink">{t('missingSlot')}</p>
          <Link
            href={`/doctors/${doctor.id}`}
            className="inline-flex text-xs font-semibold text-brand hover:underline"
          >
            {common('back')}
          </Link>
        </Card>
      </BookingShell>
    );
  }

  if (result) {
    const appointment = result.appointment;
    const checkout = result.checkout;
    return (
      <BookingShell>
        <Card className="space-y-4">
          <div className="text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-success/10 text-success">
              <CheckCircle2 className="h-8 w-8" aria-hidden />
            </span>
            <h1 className="mt-3 font-display text-2xl font-extrabold text-ink">
              {checkout ? t('successPendingTitle') : t('successTitle')}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {checkout
                ? t('pendingBody', {
                    time: appointment.holdExpiresAt
                      ? dateTimeLabel(appointment.holdExpiresAt, locale)
                      : appointment.displayTime,
                  })
                : t('successBody', { code: appointment.bookingCode })}
            </p>
          </div>

          {checkout ? (
            <div className="rounded-2xl border border-warning/30 bg-warning/5 p-4">
              <p className="text-center text-[11px] font-semibold uppercase tracking-wide text-warning">
                {t('holdTitle')}
              </p>
              {expired ? (
                <div className="mt-2 text-center">
                  <p className="text-sm font-semibold text-danger">{t('holdExpired')}</p>
                  <p className="mt-1 text-xs text-muted">{t('holdExpiredText')}</p>
                  <Link
                    href={`/doctors/${doctor.id}`}
                    className="mt-3 inline-flex text-xs font-semibold text-brand hover:underline"
                  >
                    {t('bookAnother')}
                  </Link>
                </div>
              ) : (
                <>
                  <HoldCountdown
                    expiresAt={checkout.expiresAt}
                    onExpire={() => setExpired(true)}
                    className="mt-2"
                  />
                  <a
                    href={checkout.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand text-sm font-bold text-brand-foreground hover:bg-brand-hover"
                  >
                    <CreditCard className="h-4 w-4" aria-hidden />
                    {t('payNow', { provider: checkout.provider === 'PAYME' ? 'Payme' : 'Click' })}
                  </a>
                  <p className="mt-2 flex items-center justify-center gap-1 text-[10px] text-muted">
                    <ShieldCheck className="h-3 w-3 text-success" aria-hidden />
                    {t('onlineHint')}
                  </p>
                </>
              )}
            </div>
          ) : null}

          <BookingResultDetails appointment={appointment} />

          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href="/bookings" className="flex-1">
              <span className="flex min-h-11 w-full items-center justify-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground">
                {t('viewBookings')}
              </span>
            </Link>
            <Link href={`/doctors/${doctor.id}`} className="flex-1">
              <span className="flex min-h-11 w-full items-center justify-center rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink">
                {t('bookAnother')}
              </span>
            </Link>
          </div>
        </Card>
      </BookingShell>
    );
  }

  const steps = [t('stepDetails'), t('stepPayment'), t('stepReview')];

  return (
    <BookingShell>
      <div className="mb-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-brand">
          {t('step', { current: step, total: 3 })}
        </p>
        <h1 className="mt-1 font-display text-2xl font-extrabold text-ink">{t('title')}</h1>
      </div>

      <ol className="mb-4 grid grid-cols-3 gap-2" aria-label={t('title')}>
        {steps.map((label, index) => {
          const number = index + 1;
          const active = number === step;
          const done = number < step;
          return (
            <li key={label} className="flex flex-col items-center gap-1 text-center">
              <span
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold',
                  active
                    ? 'border-brand bg-brand text-brand-foreground'
                    : done
                      ? 'border-success bg-success/10 text-success'
                      : 'border-line bg-surface text-muted',
                )}
              >
                {done ? <Check className="h-4 w-4" aria-hidden /> : number}
              </span>
              <span
                className={cn(
                  'text-[10px] font-semibold leading-tight',
                  active ? 'text-brand' : 'text-muted',
                )}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mb-4">
        <SlotSummary doctor={doctor} service={service} slotStartAt={slotStartAt} />
      </div>

      {step === 1 ? (
        <Card className="space-y-3">
          <div className="flex gap-3">
            <DoctorAvatar
              name={doctor.fullName}
              avatarUrl={doctor.avatarUrl}
              className="h-14 w-14"
            />
            <div>
              <p className="font-semibold text-ink">{doctor.fullName}</p>
              <p className="text-xs text-muted">
                {doctor.specialtyName[locale as 'uz' | 'ru' | 'en']} · {doctor.clinic.name[locale as 'uz' | 'ru' | 'en']}
              </p>
            </div>
          </div>

          <Field label={t('patientName')} htmlFor="booking-name">
            <Input
              id="booking-name"
              value={patientName}
              onChange={(event) => setPatientName(event.target.value)}
              placeholder={t('patientNamePlaceholder')}
              autoComplete="name"
              maxLength={120}
            />
          </Field>
          <Field label={t('patientPhone')} htmlFor="booking-phone">
            <Input
              id="booking-phone"
              type="tel"
              inputMode="tel"
              value={patientPhone}
              onChange={(event) => setPatientPhone(event.target.value)}
              placeholder={t('patientPhonePlaceholder')}
              autoComplete="tel"
              dir="ltr"
            />
          </Field>

          {service.isHomeVisitAvailable ? (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted">{t('visitType')}</p>
              <div className="grid grid-cols-2 gap-2">
                {(['IN_CLINIC', 'HOME_VISIT'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setVisitType(type)}
                    className={cn(
                      'min-h-11 rounded-xl border px-3 text-xs font-semibold',
                      visitType === type
                        ? 'border-brand bg-brand/10 text-brand'
                        : 'border-line bg-surface text-muted',
                    )}
                  >
                    {type === 'IN_CLINIC' ? t('inClinic') : t('homeVisit')}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {visitType === 'HOME_VISIT' ? (
            <Field label={t('homeAddress')} htmlFor="booking-address">
              <Textarea
                id="booking-address"
                value={homeAddress}
                onChange={(event) => setHomeAddress(event.target.value)}
                placeholder={t('homeAddressPlaceholder')}
                maxLength={500}
              />
            </Field>
          ) : null}

          {error ? <ErrorLine message={error} /> : null}

          <Button className="w-full" onClick={continueFromDetails}>
            {common('next')}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card className="space-y-3">
          <p className="text-sm font-semibold text-ink">{t('paymentMethod')}</p>
          <div className="space-y-2">
            {PAYMENT_METHODS.map((method) => {
              const Icon = method.icon;
              const active = paymentProvider === method.value;
              return (
                <button
                  key={method.value}
                  type="button"
                  onClick={() => choosePayment(method.value)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors',
                    active
                      ? 'border-brand bg-brand/5 ring-1 ring-brand/30'
                      : 'border-line bg-surface hover:border-brand/40',
                  )}
                  aria-pressed={active}
                >
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                      active ? 'bg-brand text-brand-foreground' : 'bg-subtle text-muted',
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">
                      {method.value === 'AT_CLINIC'
                        ? t('atClinic')
                        : method.value === 'PAYME'
                          ? t('payme')
                          : t('click')}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                      {method.value === 'AT_CLINIC' ? t('atClinicHint') : t('onlineHint')}
                    </span>
                  </span>
                  {active ? <Check className="mt-1 h-4 w-4 text-brand" aria-hidden /> : null}
                </button>
              );
            })}
          </div>

          {error ? <ErrorLine message={error} /> : null}

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => goTo(1)}>
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {common('back')}
            </Button>
            <Button className="flex-1" onClick={() => goTo(3)}>
              {common('next')}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 3 ? (
        <Card className="space-y-3">
          <p className="text-sm font-semibold text-ink">{t('stepReview')}</p>
          <dl className="divide-y divide-line text-sm">
            <Row label={t('patientName')} value={patientName} />
            <Row label={t('patientPhone')} value={formatUzPhone(normalizeUzPhone(patientPhone) ?? patientPhone)} />
            <Row
              label={t('visitType')}
              value={visitType === 'HOME_VISIT' ? t('homeVisit') : t('inClinic')}
            />
            <Row
              label={t('paymentMethod')}
              value={
                paymentProvider === 'AT_CLINIC'
                  ? t('atClinic')
                  : paymentProvider === 'PAYME'
                    ? t('payme')
                    : t('click')
              }
            />
            <Row label={t('price')} value={money(service.priceTiyin, locale)} strong />
          </dl>
          <p className="rounded-xl bg-subtle px-3 py-2 text-[11px] text-muted">{t('policy')}</p>

          {error ? <ErrorLine message={error} /> : null}

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => goTo(2)}>
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {common('back')}
            </Button>
            <Button className="flex-1" onClick={() => void confirm()} loading={submitting}>
              {t('confirm')}
              <Check className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </Card>
      ) : null}
    </BookingShell>
  );
}

function SlotSummary({
  doctor,
  service,
  slotStartAt,
}: {
  doctor: DoctorDetail;
  service: DoctorDetail['services'][number] | null;
  slotStartAt: string;
}) {
  const locale = useLocale();
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 bg-subtle/40">
      <div className="flex min-w-0 items-center gap-3">
        <DoctorAvatar name={doctor.fullName} avatarUrl={doctor.avatarUrl} className="h-11 w-11" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{doctor.fullName}</p>
          <p className="truncate text-[11px] text-muted">
            {doctor.clinic.name[locale as 'uz' | 'ru' | 'en']} ·{' '}
            {doctor.branch.address[locale === 'ru' ? 'ru' : 'uz']}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-right">
        {slotStartAt ? (
          <Badge tone="brand">
            <CalendarClock className="h-3 w-3" aria-hidden />
            {dateTimeLabel(slotStartAt, locale)}
          </Badge>
        ) : null}
        {service ? (
          <span className="text-sm font-bold tabular-nums text-ink">
            {money(service.priceTiyin, locale)}
          </span>
        ) : null}
      </div>
    </Card>
  );
}

function BookingResultDetails({
  appointment,
}: {
  appointment: CreateAppointmentResponse['appointment'];
}) {
  const t = useTranslations('Booking');
  const locale = useLocale();
  return (
    <dl className="divide-y divide-line rounded-2xl border border-line text-sm">
      <Row label={t('doctor')} value={appointment.doctorName} />
      <Row
        label={t('clinic')}
        value={`${appointment.clinicName[locale === 'ru' ? 'ru' : 'uz']} · ${
          appointment.branchAddress[locale === 'ru' ? 'ru' : 'uz']
        }`}
      />
      <Row
        label={t('slot')}
        value={`${appointment.displayDate} · ${appointment.displayTime}`}
      />
      <Row label={t('service')} value={appointment.serviceName[locale === 'ru' ? 'ru' : 'uz']} />
      <Row label={t('total')} value={money(appointment.priceTiyin, locale)} strong />
      <Row label={t('bookingCode')} value={appointment.bookingCode} />
    </dl>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd
        className={cn(
          'max-w-[65%] text-right text-xs',
          strong ? 'font-bold tabular-nums text-ink' : 'font-medium text-ink',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function ErrorLine({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-1.5 rounded-xl bg-danger/10 px-3 py-2 text-xs font-medium text-danger"
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      {message}
    </p>
  );
}

export default function BookPage() {
  return (
    <Suspense fallback={<BookingSkeleton />}>
      <BookCheckout />
    </Suspense>
  );
}
