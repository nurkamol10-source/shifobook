export type FunnelEventName =
  | 'search_executed'
  | 'slot_tapped'
  | 'checkout_started'
  | 'payment_method_selected'
  | 'booking_confirmed'
  | 'lab_pdf_opened';

type PropValue = string | number | boolean | null | undefined;
export type FunnelProps = Record<string, PropValue>;

const ALLOWED_PROPS: Record<FunnelEventName, readonly string[]> = {
  search_executed: [
    'query_length',
    'specialty_slug',
    'district_slug',
    'metro_slug',
    'date_bucket',
    'result_count',
    'sort',
    'locale',
  ],
  slot_tapped: [
    'doctor_id',
    'specialty_slug',
    'clinic_id',
    'slot_date',
    'slot_time',
    'slot_position',
  ],
  checkout_started: [
    'doctor_id',
    'service_id',
    'price_tiyin',
    'payment_methods_shown',
    'visit_type',
    'locale',
  ],
  payment_method_selected: [
    'payment_method',
    'price_tiyin',
    'is_bnpl_eligible',
    'is_corporate_wallet',
    'visit_type',
  ],
  booking_confirmed: [
    'appointment_id',
    'doctor_id',
    'clinic_id',
    'status',
    'payment_method',
    'price_tiyin',
    'lead_time_hours',
  ],
  lab_pdf_opened: ['lab_result_id', 'clinic_id', 'days_since_publish'],
};

function sanitize(name: FunnelEventName, props: FunnelProps): Record<string, PropValue> {
  const allowed = ALLOWED_PROPS[name];
  const clean: Record<string, PropValue> = {};
  for (const [key, value] of Object.entries(props)) {
    if (!allowed.includes(key)) {
      if (process.env.NODE_ENV !== 'production') {
        console.warn(`[analytics] dropped unknown property "${key}" for ${name}`);
      }
      continue;
    }
    if (value === undefined) {
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

/**
 * PostHog-compatible funnel wrapper. If the public key is absent this is a strict
 * no-op: no script is loaded and no network request is made.
 */
export function track(name: FunnelEventName, props: FunnelProps = {}): void {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY || typeof window === 'undefined') {
    return;
  }
  try {
    window.posthog?.capture(name, sanitize(name, props));
  } catch {
    // Analytics must never break a booking flow.
  }
}
