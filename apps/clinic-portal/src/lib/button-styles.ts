import clsx from 'clsx';

export const VARIANTS = {
  primary: 'bg-brand text-brand-foreground',
  secondary: 'bg-surface text-ink border-line',
  outline: 'bg-transparent text-brand border-brand hover:bg-brand/10 hover:text-brand-foreground',
  ghost: 'bg-transparent text-underline text-brand hover:bg-subtle',
  danger: 'bg-danger text-danger-foreground border-danger hover:bg-danger/10',
};

export const SIZES = {
  sm: 'px-3 py-1 text-sm font-semibold',
  md: 'px-4 py-2 text-sm font-semibold',
  lg: 'px-6 py-3 text-base font-semibold',
  icon: 'h-8 w-8',
};

export function buttonClass(
  variant: keyof typeof VARIANTS,
  size: keyof typeof SIZES,
  className?: string
): string {
  return clsx(`${VARIANTS[variant]} ${SIZES[size]}${className ? ` ${className}` : ''}`);
}

export const cn = clsx;
