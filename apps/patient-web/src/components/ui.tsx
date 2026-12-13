// Pure presentational components - NO 'use client' directive
// importable from Server Components
import type { ReactNode } from 'react';
import { cn } from '@/lib/button-styles';

// Button - pure presentational
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  ...props
}: {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  loading?: boolean;
  className?: string;
  children?: ReactNode;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
}) {
  return (
    <button
      type={props.type ?? 'button'}
      className={cn('rounded-lg bg-primary text-primary-foreground hover:bg-primary/90', buttonClass(variant, size, className), 'inline-flex items-center gap-2 px-4 py-2 text-sm font-medium')}
      disabled={disabled || loading}
      aria-busy={loading}
    >
      {loading ? (
        <span className="inline-block h-4 w-4 animate-spin rounded-border border-current border-t-transparent" />
      ) : null}
      {children}
    </button>
  );
}

// Badge - pure presentational
export function Badge({
  variant = 'default',
  className,
  children,
}: {
  variant?: 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'default';
  className?: string;
  children?: ReactNode;
}) {
  const variantClass = cn(
    'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
    {
      default: 'border-muted text-muted',
      primary: 'bg-primary text-primary-foreground',
      secondary: 'border-line text-ink',
      success: 'bg-success text-success-foreground',
      danger: 'bg-danger text-danger-foreground',
      warning: 'bg-warning text-warning-foreground',
    }[variant]
  );
  return <span className={cn(variantClass, className)}>{children}</span>;
}

// Card - pure presentational
export function Card({
  className,
  title,
  children,
}: {
  className?: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('rounded-lg bg-surface border border-line p-4 shadow-sm', className)}>
      {title && (
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
        </div>
      )}
      {children}
    </div>
  );
}

// EmptyState - pure presentational
export function EmptyState({
  title,
  text,
  action,
  icon,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center gap-3 py-10 text-center">
      {icon ? <div className="text-brand">{icon}</div> : null}
      <div>
        <p className="text-sm font-semibold text-ink">{title}</p>
        {text ? <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p> : null}
      </div>
      {action}
    </Card>
  );
}

// Field - pure presentational
export function Field({
  className,
  label,
  children,
}: {
  className?: string;
  label?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn('space-y-1', className)}>
      {label && (
        <p className="text-xs font-medium text-muted">{label}</p>
      )}
      <div>{children}</div>
    </div>
  );
}

// Table components - HTML table elements
export function TableRow({ className, children }: { className?: string; children: ReactNode }) {
  return <tr className={className}>{children}</tr>;
}

export function TableHead({ className, children }: { className?: string; children: ReactNode }) {
  return <thead className={className}>{children}</thead>;
}

export function TableCell({ className, children }: { className?: string; children: ReactNode }) {
  return <td className={className}>{children}</td>;
}

export function Table({ className, children }: { className?: string; children: ReactNode }) {
  return <table className={className}>{children}</table>;
}

// Skeleton - pure presentational
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('h-6 w-full rounded bg-line/20 animate-pulse', className)} />;
}
