'use client';

import {
  Bell,
  Globe2,
  LogOut,
  Moon,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';
import { formatUzPhone, normalizeUzPhone, SUPPORTED_LOCALES } from '@shifobook/shared';
import { Badge, Button, Card, Field, Input, Modal, Select, Skeleton } from '@/components/ui';
import { AuthPanel } from '@/components/auth-panel';
import { usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import { useAuth } from '@/lib/auth';
import { useTheme, type ThemePreference } from '@/lib/theme';

type Relationship = 'CHILD' | 'PARENT' | 'SPOUSE' | 'OTHER';

interface FamilyMember {
  id: string;
  fullName: string;
  phone: string;
  relationship: Relationship;
}

const RELATIONSHIPS: Relationship[] = ['CHILD', 'PARENT', 'SPOUSE', 'OTHER'];
const THEMES: ThemePreference[] = ['light', 'dark', 'system'];

function storageKey(userId: string): string {
  return `shifobook.family.v1.${userId}`;
}

function readFamily(userId: string): FamilyMember[] {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as FamilyMember[];
    return Array.isArray(parsed)
      ? parsed.filter((item) => item && item.id && item.fullName && item.phone)
      : [];
  } catch {
    return [];
  }
}

function writeFamily(userId: string, members: FamilyMember[]): void {
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(members));
  } catch {
    // Storage can be unavailable in private mode.
  }
}

export default function ProfilePage() {
  const t = useTranslations('Profile');
  const authT = useTranslations('Auth');
  const common = useTranslations('Common');
  const errors = useTranslations('Errors');
  const localeT = useTranslations('Locale');
  const themeT = useTranslations('Theme');
  const { ready, user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const locale = useLocale();
  const pathname = usePathname();

  const [family, setFamily] = useState<FamilyMember[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<FamilyMember | null>(null);
  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [relationship, setRelationship] = useState<Relationship>('CHILD');
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);

  useEffect(() => {
    if (user) {
      setFamily(readFamily(user.id));
    }
  }, [user]);

  const persist = (next: FamilyMember[]) => {
    if (!user) {
      return;
    }
    setFamily(next);
    writeFamily(user.id, next);
    setNotice(t('saved'));
    window.setTimeout(() => setNotice(null), 2500);
  };

  const openCreate = () => {
    setEditing(null);
    setMemberName('');
    setMemberPhone('');
    setRelationship('CHILD');
    setFormError(null);
    setEditorOpen(true);
  };

  const openEdit = (member: FamilyMember) => {
    setEditing(member);
    setMemberName(member.fullName);
    setMemberPhone(formatUzPhone(member.phone));
    setRelationship(member.relationship);
    setFormError(null);
    setEditorOpen(true);
  };

  const submitMember = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (memberName.trim().length < 2) {
      setFormError(common('required'));
      return;
    }
    const normalized = normalizeUzPhone(memberPhone);
    if (!normalized) {
      setFormError(errors('INVALID_UZ_PHONE'));
      return;
    }
    const next: FamilyMember[] = editing
      ? family.map((item) =>
          item.id === editing.id
            ? {
                ...item,
                fullName: memberName.trim(),
                phone: normalized,
                relationship,
              }
            : item,
        )
      : [
          ...family,
          {
            id: `fm_${Date.now().toString(36)}`,
            fullName: memberName.trim(),
            phone: normalized,
            relationship,
          },
        ];
    persist(next);
    setEditorOpen(false);
  };

  const removeMember = (member: FamilyMember) => {
    persist(family.filter((item) => item.id !== member.id));
  };

  const changeLocale = (next: string) => {
    if (next === locale) {
      return;
    }
    const search = typeof window === 'undefined' ? '' : window.location.search;
    const hash = typeof window === 'undefined' ? '' : window.location.hash;
    const path = pathname === '/' ? '' : pathname;
    window.location.assign(`/${next}${path}${search}${hash}`);
  };

  const confirmLogout = async () => {
    setLogoutBusy(true);
    try {
      await logout();
      setLogoutOpen(false);
      window.location.assign(`/${locale}`);
    } finally {
      setLogoutBusy(false);
    }
  };

  if (!ready) {
    return (
      <div className="mx-auto max-w-3xl space-y-3 px-4 py-6">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        <h1 className="font-display text-2xl font-extrabold text-ink">{t('title')}</h1>
        <p className="mt-1 text-xs text-muted">{t('loginRequired')}</p>
        <div className="mt-4">
          <AuthPanel title={t('title')} text={t('loginRequired')} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold text-ink md:text-3xl">{t('title')}</h1>
        <p className="mt-1 text-xs text-muted">{t('subtitle')}</p>
      </header>

      {notice ? (
        <p className="rounded-xl bg-success/10 px-3 py-2 text-xs font-medium text-success">
          {notice}
        </p>
      ) : null}

      <Card className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand/20 to-info/10 text-xl font-bold text-brand">
            {user.fullName
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part[0]?.toUpperCase())
              .join('')}
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-bold text-ink">{user.fullName}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted" dir="ltr">
              <Phone className="h-3.5 w-3.5" aria-hidden />
              {formatUzPhone(user.phone)}
            </p>
          </div>
          {user.telegramId ? (
            <Badge tone="info" className="ml-auto shrink-0">
              Telegram
            </Badge>
          ) : null}
        </div>

        <dl className="divide-y divide-line rounded-xl border border-line text-sm">
          <div className="flex items-center justify-between gap-3 px-3 py-2.5">
            <dt className="text-xs text-muted">{t('phone')}</dt>
            <dd className="font-medium text-ink" dir="ltr">
              {formatUzPhone(user.phone)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 px-3 py-2.5">
            <dt className="text-xs text-muted">{t('role')}</dt>
            <dd className="font-medium text-ink">{user.role}</dd>
          </div>
        </dl>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <Globe2 className="h-4 w-4 text-brand" aria-hidden />
          <h2 className="text-sm font-bold text-ink">{t('language')}</h2>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {SUPPORTED_LOCALES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => changeLocale(item)}
              className={cn(
                'min-h-11 rounded-xl border px-2 text-xs font-semibold transition-colors',
                item === locale
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-line bg-surface text-muted hover:border-brand/40 hover:text-ink',
              )}
              aria-pressed={item === locale}
            >
              {localeT(item)}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted">{t('languageHint')}</p>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          {theme === 'dark' ? (
            <Moon className="h-4 w-4 text-brand" aria-hidden />
          ) : (
            <Sun className="h-4 w-4 text-brand" aria-hidden />
          )}
          <h2 className="text-sm font-bold text-ink">{t('theme')}</h2>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTheme(item)}
              className={cn(
                'min-h-11 rounded-xl border px-2 text-xs font-semibold transition-colors',
                item === theme
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-line bg-surface text-muted hover:border-brand/40 hover:text-ink',
              )}
              aria-pressed={item === theme}
            >
              {themeT(item)}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted">{t('themeHint')}</p>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-brand" aria-hidden />
            <div>
              <h2 className="text-sm font-bold text-ink">{t('family')}</h2>
              <p className="text-[11px] text-muted">{t('familySubtitle')}</p>
            </div>
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            {t('addMember')}
          </Button>
        </div>

        {family.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line bg-subtle/40 px-3 py-6 text-center text-xs text-muted">
            {t('noFamily')}
          </p>
        ) : (
          <ul className="space-y-2">
            {family.map((member) => (
              <li
                key={member.id}
                className="flex items-center gap-3 rounded-xl border border-line bg-canvas/40 p-3"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <UserRound className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{member.fullName}</p>
                  <p className="text-[11px] text-muted" dir="ltr">
                    {formatUzPhone(member.phone)} · {t(member.relationship.toLowerCase())}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(member)}
                  aria-label={t('edit')}
                  title={t('edit')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted hover:text-brand"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => removeMember(member)}
                  aria-label={t('remove')}
                  title={t('remove')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/10 text-warning">
          <Bell className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <p className="text-sm font-semibold text-ink">{t('notifications')}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t('notificationsText')}</p>
          <p className="mt-2 flex items-center gap-1 text-[11px] font-medium text-success">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            {t('saved')}
          </p>
        </div>
      </Card>

      <Button variant="outline" className="w-full text-danger" onClick={() => setLogoutOpen(true)}>
        <LogOut className="h-4 w-4" aria-hidden />
        {t('logout')}
      </Button>

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={t('addMember')}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setEditorOpen(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" form="family-form" className="flex-1">
              {common('save')}
            </Button>
          </>
        }
      >
        <form id="family-form" onSubmit={submitMember} className="space-y-3">
          <Field label={t('memberName')} htmlFor="family-name">
            <Input
              id="family-name"
              value={memberName}
              onChange={(event) => setMemberName(event.target.value)}
              autoComplete="name"
              maxLength={120}
            />
          </Field>
          <Field label={t('memberPhone')} htmlFor="family-phone">
            <Input
              id="family-phone"
              type="tel"
              inputMode="tel"
              dir="ltr"
              value={memberPhone}
              onChange={(event) => setMemberPhone(event.target.value)}
              placeholder="+998 90 123 45 67"
              autoComplete="tel"
            />
          </Field>
          <Field label={t('relationship')} htmlFor="family-relationship">
            <Select
              id="family-relationship"
              value={relationship}
              onChange={(event) => setRelationship(event.target.value as Relationship)}
            >
              {RELATIONSHIPS.map((item) => (
                <option key={item} value={item}>
                  {t(item.toLowerCase())}
                </option>
              ))}
            </Select>
          </Field>
          {formError ? (
            <p role="alert" className="text-xs font-medium text-danger">
              {formError}
            </p>
          ) : null}
        </form>
      </Modal>

      <Modal
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        title={t('logout')}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setLogoutOpen(false)}>
              {common('cancel')}
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              loading={logoutBusy}
              onClick={() => void confirmLogout()}
            >
              {t('logout')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">{authT('logoutConfirm')}</p>
      </Modal>
    </div>
  );
}
