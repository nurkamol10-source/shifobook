'use client';

import type { ReactNode } from 'react';
import { AuthPanel } from '@/components/auth-panel';
import { Skeleton } from '@/components/ui';
import { useAuth } from '@/lib/auth';

export function AuthSkeleton() {
  return (
    <div className="mx-auto max-w-md space-y-3">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

export function RequireAuth({
  children,
  title,
  text,
}: {
  children: ReactNode;
  title?: string;
  text?: string;
}) {
  const { ready, user } = useAuth();

  if (!ready) {
    return <AuthSkeleton />;
  }
  if (!user) {
    return <AuthPanel title={title} text={text} />;
  }
  return <>{children}</>;
}
