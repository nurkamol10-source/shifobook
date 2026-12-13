import { PhoneCall, ShieldCheck, Stethoscope } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export async function SiteFooter() {
  const t = await getTranslations('Footer');
  const year = new Date().getFullYear();

  return (
    <footer className="mt-10 border-t border-line bg-surface/60">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-brand-foreground">
              <Stethoscope className="h-4 w-4" aria-hidden />
            </span>
            <span className="font-display text-base font-bold text-ink">ShifoBook</span>
          </div>
          <p className="mt-3 max-w-xs text-xs leading-relaxed text-muted">{t('about')}</p>
          <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-danger">
            <PhoneCall className="h-3.5 w-3.5" aria-hidden />
            {t('emergency')}
          </p>
        </div>

        <div className="flex flex-wrap items-start gap-x-6 gap-y-2 text-xs font-semibold text-muted">
          <Link href="/search" className="hover:text-brand">
            {t('contact')}
          </Link>
          <span>{t('privacy')}</span>
          <span>{t('terms')}</span>
        </div>

        <div className="text-xs leading-relaxed text-muted">
          <p className="flex items-start gap-1.5">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
            {t('disclaimer')}
          </p>
          <p className="mt-3 text-[11px] text-muted/80">{t('rights', { year })}</p>
        </div>
      </div>
    </footer>
  );
}
