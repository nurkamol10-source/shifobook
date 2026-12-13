'use client';

import { ArrowLeft, LockKeyhole, MessageCircle, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { formatUzPhone, normalizeUzPhone } from '@shifobook/shared';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, Field, Input } from '@/components/ui';

export function AuthPanel({
  title,
  text,
  onSuccess,
}: {
  title?: string;
  text?: string;
  onSuccess?: () => void;
}) {
  const t = useTranslations('Auth');
  const errors = useTranslations('Errors');
  const { sendOtp, verifyOtp, telegramLinkToken } = useAuth();

  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [code, setCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errorMessage = (caught: unknown): string => {
    if (caught instanceof ApiError) {
      if (caught.code === 'NETWORK') {
        return errors('NETWORK');
      }
      if (errors.has(caught.code)) {
        return errors(caught.code);
      }
    }
    return errors('generic');
  };

  const submitPhone = async () => {
    setError(null);
    const normalized = normalizeUzPhone(phone);
    if (!normalized) {
      setError(t('errorPhone'));
      return;
    }
    setLoading(true);
    try {
      const result = await sendOtp(normalized);
      setNormalizedPhone(normalized);
      setDevCode(result.devCode ?? null);
      setStep('code');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  const submitCode = async () => {
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) {
      setError(t('errorInvalid'));
      return;
    }
    setLoading(true);
    try {
      await verifyOtp(normalizedPhone, code.trim(), fullName.trim() || undefined);
      onSuccess?.();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="mx-auto w-full max-w-md">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <LockKeyhole className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-ink">{title ?? t('title')}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">{text ?? t('subtitle')}</p>
        </div>
      </div>

      {telegramLinkToken ? (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-brand/10 p-3 text-xs font-medium text-brand">
          <MessageCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t('tgLinked')}
        </p>
      ) : null}

      {step === 'phone' ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submitPhone();
          }}
        >
          <Field label={t('phoneLabel')} htmlFor="auth-phone">
            <Input
              id="auth-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t('phonePlaceholder')}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
            />
          </Field>
          {error ? (
            <p role="alert" className="text-xs font-medium text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="w-full" loading={loading}>
            {t('sendCode')}
          </Button>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden />
            ShifoBook · +998
          </p>
        </form>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submitCode();
          }}
        >
          <p className="rounded-xl bg-subtle px-3 py-2 text-xs text-muted">
            {t('codeSent', { phone: formatUzPhone(normalizedPhone) })}
          </p>
          {devCode ? (
            <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs font-semibold text-warning">
              {t('devCode', { code: devCode })}
            </p>
          ) : null}
          <Field label={t('codeLabel')} htmlFor="auth-code">
            <Input
              id="auth-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder={t('codePlaceholder')}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              className="text-center text-lg font-semibold tracking-[0.4em]"
              required
            />
          </Field>
          <Field label={t('fullNameLabel')} hint={t('fullNameHint')} htmlFor="auth-name">
            <Input
              id="auth-name"
              autoComplete="name"
              placeholder={t('fullNamePlaceholder')}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            />
          </Field>
          {error ? (
            <p role="alert" className="text-xs font-medium text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="w-full" loading={loading}>
            {t('verify')}
          </Button>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand"
              onClick={() => {
                setStep('phone');
                setCode('');
                setError(null);
                setDevCode(null);
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              {t('changePhone')}
            </button>
            <button
              type="button"
              className="text-xs font-semibold text-brand hover:underline"
              onClick={() => void submitPhone()}
              disabled={loading}
            >
              {t('resend')}
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}
