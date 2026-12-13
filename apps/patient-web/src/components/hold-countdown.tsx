'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

export function HoldCountdown({
  expiresAt,
  totalSeconds = 600,
  onExpire,
  className,
}: {
  expiresAt: string;
  totalSeconds?: number;
  onExpire?: () => void;
  className?: string;
}) {
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)),
  );
  const expired = useRef(false);

  useEffect(() => {
    const tick = () => {
      const next = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setRemaining(next);
      if (next === 0 && !expired.current) {
        expired.current = true;
        onExpire?.();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, onExpire]);

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const percent = Math.max(0, Math.min(100, (remaining / totalSeconds) * 100));

  return (
    <div className={cn('space-y-1.5', className)}>
      <p
        className={cn(
          'text-center font-display text-3xl font-extrabold tabular-nums',
          remaining <= 60 ? 'text-danger' : 'text-ink',
        )}
        aria-live="polite"
      >
        {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-subtle">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-1000',
            remaining <= 60 ? 'bg-danger' : 'bg-brand',
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
