'use client';

import { Globe2, LogIn, Moon, Stethoscope, Sun, UserRound } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { Link } from '@/i18n/navigation';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { SUPPORTED_LOCALES } from '@shifobook/shared';
import { useTheme } from '@/lib/theme';

export function LocaleSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations('Locale');

  const change = (nextLocale: string) => {
    if (nextLocale === locale) {
      return;
    }
    const search = typeof window === 'undefined' ? '' : window.location.search;
    const hash = typeof window === 'undefined' ? '' : window.location.hash;
    const path = pathname === '/' ? '' : pathname;
    window.location.assign(`/${nextLocale}${path}${search}${hash}`);
  };

  return (
    <label className="relative inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2 py-1.5 text-xs font-semibold text-muted">
      <Globe2 className="h-4 w-4" aria-hidden />
      <span className="sr-only">{t('uz')}</span>
      <select
        aria-label="Language"
        value={locale}
        onChange={(event) => change(event.target.value)}
        className="cursor-pointer appearance-none bg-transparent pr-1 text-xs font-semibold text-ink focus:outline-none"
      >
        {SUPPORTED_LOCALES.map((item) => (
          <option key={item} value={item}>
            {t(item)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ThemeToggle() {
  const t = useTranslations('Theme');
  const { resolvedTheme, toggle } = useTheme();

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={t('toggle')}
      title={t('toggle')}
      className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-brand"
    >
      {resolvedTheme === 'dark' ? (
        <Sun className="h-4 w-4" aria-hidden />
      ) : (
        <Moon className="h-4 w-4" aria-hidden />
      )}
    </button>
  );
}

export function SiteHeader() {
  const t = useTranslations('Nav');
  const pathname = usePathname();
  const { ready, user } = useAuth();

  const navItems = [
    { href: '/search', label: t('search') },
    { href: '/bookings', label: t('bookings') },
    { href: '/labs', label: t('labs') },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-brand-foreground shadow-sm">
            <Stethoscope className="h-5 w-5" aria-hidden />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-lg font-bold tracking-tight text-ink">ShifoBook</span>
            <span className="mt-0.5 hidden text-[10px] font-medium text-muted sm:block">
              {t('home')}
            </span>
          </span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                  active ? 'bg-brand/10 text-brand' : 'text-muted hover:bg-subtle hover:text-ink',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <LocaleSwitcher />
          <ThemeToggle />
          {ready ? (
            user ? (
              <Link
                href="/profile"
                className="flex h-9 items-center gap-2 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink hover:border-brand"
              >
                <UserRound className="h-4 w-4 text-brand" aria-hidden />
                <span className="hidden max-w-24 truncate sm:inline">{user.fullName}</span>
              </Link>
            ) : (
              <Link
                href="/profile"
                className="flex h-9 items-center gap-1.5 rounded-xl bg-brand px-3 text-xs font-semibold text-brand-foreground shadow-sm hover:bg-brand-hover"
              >
                <LogIn className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">{t('login')}</span>
              </Link>
            )
          ) : (
            <span className="h-9 w-9 animate-pulse rounded-xl bg-subtle" />
          )}
        </div>
      </div>
    </header>
  );
}
