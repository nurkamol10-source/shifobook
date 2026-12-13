import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';

export function DoctorAvatar({
  name,
  avatarUrl,
  className,
}: {
  name: string;
  avatarUrl?: string | null;
  className?: string;
}) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={cn('h-14 w-14 rounded-2xl object-cover', className)}
        loading="lazy"
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        'flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand/15 via-brand/10 to-info/10 text-lg font-bold text-brand',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
