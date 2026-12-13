const DURATION_RE = /^(\d+)\s*(ms|s|m|h|d)?$/i;

const UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/** Parses env-style durations ("15m", "30d", "900s") into milliseconds. */
export function parseDurationMs(value: string, fallbackMs: number): number {
  const match = DURATION_RE.exec(value.trim());
  if (!match) {
    return fallbackMs;
  }
  const amount = Number(match[1]);
  const unit = (match[2] ?? 'ms').toLowerCase();
  const multiplier = UNIT_MS[unit];
  if (!Number.isFinite(amount) || multiplier === undefined) {
    return fallbackMs;
  }
  return amount * multiplier;
}
