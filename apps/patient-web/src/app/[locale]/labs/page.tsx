'use client';

import {
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  Lock,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LabDownloadResponse, LabResultDto } from '@shifobook/shared';
import { AuthPanel } from '@/components/auth-panel';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { dateLabel } from '@/lib/format';

interface ViewerState {
  lab: LabResultDto;
  url: string | null;
  expiresAt: number | null;
}

function fileSizeLabel(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb < 0.1 ? (bytes / 1024).toFixed(0) : mb.toFixed(1);
}

function daysSince(value: string): number {
  return Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 86_400_000));
}

export default function LabsPage() {
  const t = useTranslations('Labs');
  const common = useTranslations('Common');
  const errors = useTranslations('Errors');
  const locale = useLocale();
  const { ready, user } = useAuth();

  const [labs, setLabs] = useState<LabResultDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const trackedRef = useRef<string | null>(null);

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
      .listLabs()
      .then((response) => {
        if (!cancelled) {
          setLabs(response.items);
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
  }, [user, messageFor]);

  const fetchUrl = useCallback(
    async (lab: LabResultDto, shouldTrack: boolean) => {
      setViewerLoading(true);
      setViewerError(null);
      try {
        const download: LabDownloadResponse = await api.getLabDownload(lab.id);
        setViewer({
          lab,
          url: download.url,
          expiresAt: Date.now() + download.expiresInSeconds * 1000,
        });
        if (shouldTrack && trackedRef.current !== `${lab.id}:${download.url}`) {
          trackedRef.current = `${lab.id}:${download.url}`;
          track('lab_pdf_opened', {
            lab_result_id: lab.id,
            days_since_publish: daysSince(lab.createdAt),
          });
        }
      } catch (caught) {
        setViewerError(messageFor(caught));
      } finally {
        setViewerLoading(false);
      }
    },
    [messageFor],
  );

  const openLab = (lab: LabResultDto) => {
    trackedRef.current = null;
    setViewer({ lab, url: null, expiresAt: null });
    void fetchUrl(lab, true);
  };

  const closeViewer = () => {
    setViewer(null);
    setViewerError(null);
    setViewerLoading(false);
    trackedRef.current = null;
  };

  useEffect(() => {
    if (!viewer?.expiresAt || !viewer.url) {
      return;
    }
    const delay = Math.max(5_000, viewer.expiresAt - Date.now() - 5_000);
    const timer = window.setTimeout(() => {
      void fetchUrl(viewer.lab, false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [viewer?.expiresAt, viewer?.url, viewer?.lab, fetchUrl]);

  useEffect(() => {
    if (!viewer) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeViewer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewer]);

  if (!ready) {
    return (
      <div className="mx-auto max-w-4xl space-y-3 px-4 py-6">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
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

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold text-ink md:text-3xl">{t('title')}</h1>
        <p className="mt-1 text-xs text-muted">{t('subtitle')}</p>
      </header>

      <p className="mt-4 flex items-start gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-[11px] text-muted">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
        {t('secure')}
      </p>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-danger/10 px-3 py-2 text-xs font-medium text-danger"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-4 space-y-3">
        {loading ? (
          <>
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </>
        ) : labs.length === 0 ? (
          <EmptyState
            icon={<FlaskConical className="h-8 w-8" aria-hidden />}
            title={t('empty')}
            text={t('emptyText')}
          />
        ) : (
          labs.map((lab) => {
            const title = locale === 'ru' ? lab.title.ru : lab.title.uz;
            const clinic = locale === 'ru' ? lab.clinicName.ru : lab.clinicName.uz;
            return (
              <Card key={lab.id} as="article" className="space-y-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
                    <FileText className="h-6 w-6" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-bold leading-tight text-ink">{title}</h2>
                    <p className="mt-0.5 truncate text-xs text-muted">{clinic}</p>
                    <p className="mt-1 text-[11px] text-muted">
                      {t('published', { date: dateLabel(lab.createdAt, locale) })} ·{' '}
                      {t('fileSize', { size: fileSizeLabel(lab.fileSizeBytes) })}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {lab.pushedToTg ? (
                    <Badge tone="success">
                      <Send className="h-3 w-3" aria-hidden />
                      {t('pushedToTg')}
                    </Badge>
                  ) : null}
                  <Badge tone="neutral">
                    <Lock className="h-3 w-3" aria-hidden />
                    PDF
                  </Badge>
                </div>

                <Button onClick={() => openLab(lab)} className="w-full sm:w-auto">
                  {t('open')}
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </Button>
              </Card>
            );
          })
        )}
      </div>

      {viewer ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('viewerTitle')}
          className="fixed inset-0 z-[70] flex flex-col bg-canvas/95 backdrop-blur-sm"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line bg-surface px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">
                {locale === 'ru' ? viewer.lab.title.ru : viewer.lab.title.uz}
              </p>
              <p className="truncate text-[11px] text-muted">
                {locale === 'ru' ? viewer.lab.clinicName.ru : viewer.lab.clinicName.uz}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void fetchUrl(viewer.lab, false)}
                disabled={viewerLoading}
                aria-label={t('refreshLink')}
                title={t('refreshLink')}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-muted hover:text-brand disabled:opacity-50"
              >
                <RefreshCw className={viewerLoading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} aria-hidden />
              </button>
              {viewer.url ? (
                <a
                  href={viewer.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('openInNewTab')}
                  title={t('openInNewTab')}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-muted hover:text-brand"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden />
                </a>
              ) : null}
              {viewer.url ? (
                <a
                  href={viewer.url}
                  download
                  aria-label={t('download')}
                  title={t('download')}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-muted hover:text-brand"
                >
                  <Download className="h-4 w-4" aria-hidden />
                </a>
              ) : null}
              <button
                type="button"
                onClick={closeViewer}
                aria-label={t('close')}
                title={t('close')}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-muted hover:text-danger"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            {viewerLoading && !viewer.url ? (
              <div className="flex flex-1 items-center justify-center">
                <RefreshCw className="h-6 w-6 animate-spin text-brand" aria-hidden />
              </div>
            ) : viewerError ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
                <p role="alert" className="text-sm font-medium text-danger">
                  {viewerError}
                </p>
                <Button variant="outline" onClick={() => void fetchUrl(viewer.lab, false)}>
                  {common('retry')}
                </Button>
              </div>
            ) : viewer.url ? (
              <>
                <iframe
                  key={viewer.url}
                  title={t('viewerTitle')}
                  src={viewer.url}
                  className="min-h-0 flex-1 border-0 bg-surface"
                />
                <div className="border-t border-line bg-surface px-4 py-2 text-center">
                  <p className="text-[10px] text-muted">{t('expiresNote')}</p>
                  <a
                    href={viewer.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-0.5 inline-block text-[11px] font-semibold text-brand hover:underline"
                  >
                    {t('noPreview')}
                  </a>
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
