---
name: analytics-funnel-skill
description: ShifoBook analytics funnel rules — six canonical events, privacy-safe payloads, PostHog-compatible wrapper with dev no-op, funnel dashboards. Use when adding tracking to search, booking checkout, payments, or labs.
---

# analytics-funnel-skill

## 1. Canonical events (do not invent variants)

| Event                     | When                                | Allowed properties                                                                                                                      |
| ------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `search_executed`         | Search submitted or filters changed | `query_length`, `specialty_slug`, `district_slug`, `metro_slug`, `date_bucket` (today/tomorrow/later), `result_count`, `sort`, `locale` |
| `slot_tapped`             | Live slot pill clicked              | `doctor_id`, `specialty_slug`, `clinic_id`, `slot_date`, `slot_time`, `slot_position`                                                   |
| `checkout_started`        | Booking Step 1 opened               | `doctor_id`, `service_id`, `price_tiyin` (string), `payment_methods_shown`, `visit_type`, `locale`                                      |
| `payment_method_selected` | Method chosen                       | `payment_method`, `price_tiyin`, `is_bnpl_eligible`, `is_corporate_wallet`, `visit_type`                                                |
| `booking_confirmed`       | API returns confirmed/pending       | `appointment_id`, `doctor_id`, `clinic_id`, `status`, `payment_method`, `price_tiyin`, `lead_time_hours`                                |
| `lab_pdf_opened`          | Vault PDF opened                    | `lab_result_id`, `clinic_id`, `days_since_publish`                                                                                      |

Never send: patient name, phone, Telegram ID, symptoms/triage text, lab titles, addresses, free-text
search query, payment transaction IDs, tokens.

## 2. Wrapper contract

Create once in `packages/shared` or `apps/patient-web/src/lib/analytics.ts`:

```ts
type AnalyticsEvent = {
  name: FunnelEventName;
  props: Record<string, string | number | boolean | null>;
};

export function track({ name, props }: AnalyticsEvent): void {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY ?? process.env.POSTHOG_KEY;
  if (!key) return; // dev/test: strict no-op, no network
  if (typeof window === 'undefined' || !window.posthog?.capture) return;
  window.posthog.capture(name, props);
}
```

- PostHog-compatible: `posthog.capture(event, properties)`. Load lazily after consent, never block
  hydration.
- Feature-flagged by env key presence. A missing key must produce **zero** network calls (tests assert
  this).
- Add a single `FunnelEventName` union and a property whitelist per event; reject unknown props in
  dev.
- Server-side events (e.g. `booking_confirmed`) use the API-side wrapper with the same names, keyed
  by an anonymous distinct ID (never phone/telegramId).
- Do not add vendor SDKs (Meta/Yandex/Outbrain) — prohibited by healthtech-security-skill.

## 3. Funnel definitions

1. **Discovery → booking**
   `search_executed → slot_tapped → checkout_started → payment_method_selected → booking_confirmed`
2. **Slot-pill direct path**
   `slot_tapped → checkout_started → booking_confirmed`
3. **Lab engagement**
   `booking_confirmed` (lab service) → `lab_pdf_opened`
4. **Drop-off diagnostics**
   - slot → checkout drop: inspect `payment_methods_shown`, price band, doctor.
   - payment method step: compare AT_CLINIC vs PAYME/CLICK conversion.
   - search → slot tap: zero result queries (aggregate only), district/specialty mismatch.

## 4. Dashboards & guardrails

- Reports segment by `locale`, `district_slug`, `specialty_slug`, `payment_method`, `date_bucket`.
- No health data in dashboards; aggregate counts only. Suppress segments with `< 5` users.
- `price_tiyin` is a string (BigInt-safe); format only in the dashboard layer.
- Event names are immutable; version breaking changes with a new name and deprecate the old one.
- Analytics failure must never break a booking: wrap calls in try/catch, fire-and-forget.
- QA: verify no event fires on `/book`, `/bookings`, `/labs` before consent, and that dev with no key
  makes zero requests.
