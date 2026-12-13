'use client';

import { CalendarDays, FlaskConical, Home, Search, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/cn';

export function BottomNav() {
  const t = useTranslations('Nav');
  const pathname = usePathname();

  const items = [
    { href: '/', label: t('home'), icon: Home },
    { href: '/search', label: t('search'), icon: Search },
    { href: '/bookings', label: t('bookings'), icon: CalendarDays },
    { href: '/labs', label: t('labs'), icon: FlaskConical },
    { href: '/profile', label: t('profile'), icon: UserRound },
    { href: '/dashboard', label: t('patientPortal'), icon: CalendarDays },
    { href: '/clinic-admin', label: t('forClinics'), icon: ShieldCheck },
  ];

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-xl md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto grid max-w-2xl grid-cols-7">
        {items.map((item) => {
          const active =
            item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold',
                active ? 'text-brand' : 'text-muted',
              )}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className={cn('h-5 w-5', active && 'stroke-[2.5]')} aria-hidden />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
