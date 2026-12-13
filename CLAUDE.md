# CLAUDE.md — ShifoBook Agent Operating Manual

ShifoBook is a real-time private healthcare appointment, diagnostic booking, and digital
lab-results platform for **Uzbekistan** (launch: Tashkent; next: Samarkand, Fergana).

This repository is a **pnpm + Turborepo monorepo**. This file is the source of truth for every AI
agent and engineer working here. Before changing code in a domain, read the matching skill in
`.claude/skills/<skill-name>/SKILL.md` (also mirrored as `.cursor/rules/<skill-name>.mdc`).

> **Bootstrap rule:** these skills are part of the product specification, not optional docs. Any PR
> that violates an invariant below must be rejected and fixed, even if it "works" locally.

---

## 1. Non-negotiable invariants

### 1.1 Money — `uz-payments-skill`

- All money is stored and computed in **tiyin**: `BIGINT`, `1 UZS = 100 tiyin`. Never `Float`,
  `number` cents, or string arithmetic inside business logic.
- Prisma fields are `BigInt`; application values are `bigint`; API JSON serializes money as a
  **string** (e.g. `"15000000"`) to avoid JS precision loss.
- Prices are mandatory and fixed. Validation rejects `priceTiyin <= 0`. No "price on request".
- Payme uses tiyin natively. Click amounts must be converted once at the adapter boundary.
- Payme (JSON-RPC 2.0) and Click (MD5 `prepare`/`complete`) handlers are **idempotent**: replaying
  the same callback must never double-charge, double-confirm, or double-refund.
- Click supports **full-amount cancellations only**. Never build partial refunds through Click;
  bundle home-visit fees/add-ons into one atomic order.
- A clinic-fault cancellation of a paid appointment triggers an automatic **100 % refund** and a
  1-tap rebook Telegram link. No support ticket required.

### 1.2 Time — `slot-concurrency-skill`

- Persist all timestamps as UTC (`timestamptz`). Generate slots, group by day, and format UI /
  reminders in **`Asia/Tashkent` (UTC+5, no DST)**. Never rely on server local time or `Date#getHours`.
- Slot generation (`GET /api/v1/doctors/:id/slots?date=YYYY-MM-DD`):
  1. Convert Tashkent date → UTC day bounds.
  2. Load `DoctorScheduleRule` for that ISO weekday (`1 = Mon … 7 = Sun`); none/inactive → `[]`.
  3. Step by `slotDurationMin`, skip the break window, skip slots before `now() + 30 min`
     (`60 min` for clinics without API/MIS sync).
  4. Subtract overlapping `BlockedSlot` intervals.
  5. Subtract `Appointment` rows in `PENDING_PAYMENT | CONFIRMED | CHECKED_IN | COMPLETED`;
     ignore `PENDING_PAYMENT` rows whose `holdExpiresAt < now()`.
  6. Return `{ startAt, endAt, displayTime: "14:30", available: true }` (display in Tashkent).
- Booking is guarded by **two independent layers**:
  - Redis `SET lock:slot:{doctorId}:{slotStartAt} <token> NX PX 10000` (release only with the
    matching token; 10 s TTL).
  - PostgreSQL partial unique index `uniq_active_doctor_slot` on
    `("doctorId", "slotStartAt") WHERE status IN ('PENDING_PAYMENT','CONFIRMED','CHECKED_IN','COMPLETED')`.
  - Catch Postgres `23505` and return `409 Conflict` with the next 3 open slots.
- Holds: online payment → `PENDING_PAYMENT` + `holdExpiresAt = now + 10 min` + delayed BullMQ
  `slot_lock_expiry`. Expiry sets `EXPIRED`, frees the slot, and notifies waitlist rows.
- Late webhook recovery: if payment arrives on an `EXPIRED` appointment and the slot is still free,
  re-confirm atomically; otherwise refund 100 % automatically and send a rebook link.

### 1.3 Identity & security — `healthtech-security-skill`

- All primary keys are **non-sequential `cuid()`**. Never expose auto-increment IDs.
- Every patient-owned query includes an ownership predicate (`WHERE patientId = currentUser.id`).
  Cross-tenant access → `404`/`403`, never silently scoped.
- RBAC roles: `PATIENT`, `CLINIC_ADMIN`, `RECEPTIONIST`, `DOCTOR`, `SUPER_ADMIN`. Clinic staff are
  pinned to `user.clinicId`; they can never read another clinic's appointments, labs, or analytics.
- Lab PDFs: private S3/R2/MinIO bucket, **no public ACL**, 60 s presigned GET URLs, `%PDF-` magic
  byte validation, 15 MB max, SSE at rest. Uploading staff must confirm **phone + booking code** (or
  full name) before publishing.
- OTP: 6 digits, Redis TTL 180 s, max 3 attempts / 10 min per phone + IP. Rate-limit Eskiz.uz; mask
  phone numbers and never log OTPs or JWTs.
- **Zero third-party ad pixels** (Meta, Yandex, Outbrain, etc.) on `/book`, `/bookings`, `/labs` or
  any route rendering health data. Analytics must be first-party/PostHog-compatible with no PHI.
- Never commit `.env` secrets. Use the placeholder names in `.env.example`.

### 1.4 Localization & design — `bilingual-ui-skill`

- Languages: **Uzbek Latin (`uz`), Russian (`ru`), English (`en`)**. Zero hardcoded UI strings:
  everything goes through `next-intl` keys (`messages/{uz,ru,en}.json`).
- `font-variant-numeric: tabular-nums` on all prices, times, phone numbers, and slot pills.
- All UZS display goes through `formatUzs()` from `@shifobook/shared`:
  `150 000 so'm` (uz) / `150 000 сум` (ru).
- **Dark mode is mandatory** from day one, with system preference + manual toggle + automatic
  `window.Telegram.WebApp.colorScheme` sync in the Mini App.
- Minimum touch target `44px`; patient flow must be completable in 3 taps after slot selection.

### 1.5 Telegram — `telegram-miniapp-skill`

- Verify `initData` with HMAC-SHA256 per Telegram's spec:
  `secret = HMAC_SHA256("WebAppData", BOT_TOKEN)`, then compare `HMAC_SHA256(secret, dataCheckString)`
  to `hash` in constant time. Reject `auth_date` older than 24 h.
- Use `@telegram-apps/sdk-react` primitives: `MainButton`, `BackButton`, `HapticFeedback`,
  `initData`, `colorScheme`, `requestContact`. Do not fake native UI with custom bars.
- In `NODE_ENV=development` outside Telegram, fall back to a mock user so the browser flow is
  testable; the fallback must be impossible in production.
- Bot (grammY) sends a confirmation card, 24 h + 2 h interactive reminders (confirm / reschedule /
  cancel), waitlist alerts, lab PDFs, staff `/today` queue, and an 08:00 Tashkent daily clinic
  schedule backup. Throttle broadcasts to **≤ 25 msg/sec** with exponential retry + dead-letter.

### 1.6 SEO — `seo-schema-skill`

- Every doctor/clinic page injects Schema.org JSON-LD: `MedicalClinic`, `Physician`,
  `MedicalProcedure` (as applicable), plus `BreadcrumbList`.
- Dynamic `uz`/`ru` metadata (title, description, canonical, `hreflang`, OpenGraph/Twitter) targets
  real local queries such as _"MRT narxi Toshkent"_, _"Stomatolog Chilonzor"_.
- Prices in schema use UZS (integer sum, not tiyin) and must match the visible fixed price.
- Never index private routes (`/book`, `/bookings`, `/labs`, `/profile`, portal routes); `robots.txt`
  - `noindex` on authenticated areas.

### 1.7 Analytics — `analytics-funnel-skill`

- Emit only these canonical funnel events:
  `search_executed`, `slot_tapped`, `checkout_started`, `payment_method_selected`,
  `booking_confirmed`, `lab_pdf_opened`.
- Payloads contain no names, phone numbers, symptoms, lab titles, or free-text. Use IDs/slugs/enums.
- Wrapper is a **no-op when `POSTHOG_KEY` is absent** (local/dev/test), so no network calls in tests.

---

## 2. Booking domain model (quick reference)

Appointment statuses:
`PENDING_PAYMENT → CONFIRMED → CHECKED_IN → COMPLETED`, plus `CANCELLED_BY_PATIENT`,
`CANCELLED_BY_CLINIC`, `NO_SHOW`, `EXPIRED`.

Payment providers: `AT_CLINIC`, `PAYME`, `CLICK`, `UZUM_NASIYA`, `ALIF_NASIYA`, `CORPORATE_WALLET`.

Rules:

- `AT_CLINIC` → create directly as `CONFIRMED`, `paymentStatus = UNPAID`, enqueue 24 h / 2 h reminders.
- `PAYME` / `CLICK` → `PENDING_PAYMENT` + 10-min hold + expiry job; return checkout URL.
- Free cancellation / reschedule only when **> 4 h** before `slotStartAt`; after that, clinic policy
  applies and the UI must state it. A booked slot is locked — no post-payment time changes without
  an atomic reschedule that frees the old slot and re-checks the new one.
- `commissionCharged` flips true only for `CHECKED_IN`/`COMPLETED` marketplace bookings.
  `CLINIC_DIRECT` (QR/direct link) bookings carry **0 % commission**. `NO_SHOW` is never charged.
- Reviews are allowed only for `COMPLETED` appointments; rating aggregation on `Doctor` is
  transactional.

---

## 3. Repository map

```
apps/api/                 NestJS 10 API + prisma/ (schema, migrations, seed)
apps/api/src/modules/     auth (Telegram initData, Eskiz OTP, JWT/roles), doctors (search + slots), health
apps/patient-web/         Next.js 15 patient web + Telegram Mini App (Phase 4)
apps/clinic-portal/       Next.js 15 clinic staff portal (Phase 5)
packages/shared/          Zod schemas + DTOs + Tashkent catalog + currency/time helpers
.cursor/rules/*.mdc       7 focused Cursor rules (always loaded by glob)
.claude/skills/*/SKILL.md 7 focused Claude skills (loaded on demand)
.cursor/mcp.json          Cursor MCP template (Context7, Postgres, Redis, Playwright, shadcn, Sentry)
.mcp.json                 Claude Code MCP template (same servers)
docker-compose.yml        postgres:16-alpine, redis:7-alpine, minio + private bucket init
```

Shared package is the single source for:
`TASHKENT_DISTRICTS` (12), `TASHKENT_METRO_STATIONS`, `SPECIALTIES` (uz/ru/en), `formatUzs`,
`uzsToTiyin`, `tiyinToUzs`, Tashkent date/slot helpers, and all Zod request schemas.

---

## 4. Commands

```bash
cp .env.example .env
pnpm install
pnpm docker:up          # Postgres, Redis, MinIO (private bucket auto-created)
pnpm db:migrate         # prisma migrate deploy (includes uniq_active_doctor_slot)
pnpm db:seed            # 5 clinics, 15 doctors, weekly schedules, fixed-price services
pnpm build              # turbo build (tsup shared + nest api)
pnpm dev                # shared watch + API on :4000 (Swagger at /docs)
pnpm typecheck
pnpm lint
pnpm db:studio
```

Migrations are append-only. To add a migration:
`pnpm --filter @shifobook/api exec prisma migrate dev --name <name>` — never edit an applied
migration. Raw SQL guardrails belong in their own migration file.

---

## 5. Phase discipline (`docs/BLUEPRINT.md` §7)

Work strictly phase by phase: **Phase 0** skills/MCP → **1** workspace/DB → **2** API/auth/doctors →
**3** bookings/payments/jobs → **4** patient web/Mini App → **5** clinic portal → **6** tests/README →
**7** growth features. Do not start a phase until the previous phase builds, typechecks, lints,
migrates, and seeds successfully. Every endpoint change updates shared Zod schemas first.

## 6. Definition of done for any change

1. `pnpm typecheck` and `pnpm lint` pass with zero errors.
2. `pnpm build` passes.
3. New DB shape has a committed migration + seed update; `uniq_active_doctor_slot` remains intact.
4. Money is `bigint` tiyin end-to-end; timestamps are UTC in DB and Tashkent in UI.
5. UI strings exist in all three locales; dark mode and 44px targets verified.
6. Patient-owned reads/writes have explicit ownership checks and no PHI in analytics/logs.
7. Payment callbacks are idempotent and covered by a replay test when touched.
