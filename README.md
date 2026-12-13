# ShifoBook

Real-time private healthcare appointment, diagnostic booking, and digital lab-results platform for
Uzbekistan. Launch city: **Tashkent**, expanding to Samarkand and Fergana.

> Full engineering blueprint: `../Desktop/uzbekistan_healthtech_mvp_blueprint-3.md`

## Stack

- **Monorepo:** pnpm 9 + Turborepo 2 + TypeScript (strict)
- **Patient app:** Next.js 15, Tailwind v4, shadcn/ui, next-intl (uz/ru/en), Telegram Mini App SDK
- **Clinic portal:** Next.js 15, Tailwind v4, shadcn/ui, TanStack Table
- **API:** NestJS 10, Prisma 5, PostgreSQL 16, Redis 7, BullMQ, grammY
- **Shared:** Zod schemas, i18n medical catalog, UZS/tiyin helpers, Asia/Tashkent time utilities
- **Local infra:** Docker Compose (Postgres 16, Redis 7, MinIO)

## Quick start

```bash
cp .env.example .env          # then edit LOCAL secrets
pnpm install
pnpm docker:up                # postgres, redis, minio (+ private bucket)
pnpm db:migrate               # apply migrations, incl. uniq_active_doctor_slot
pnpm db:seed                  # 5 Tashkent clinics, 15 doctors, schedules, services
pnpm build
pnpm dev                      # shared watch + NestJS API on http://localhost:4000
```

- API health: <http://localhost:4000/api/v1/health>
- OpenAPI/Swagger UI: <http://localhost:4000/docs>

> **MinIO note:** the official `minio/minio` images are no longer publicly pullable from Docker
> Hub. `docker-compose.yml` uses the Bitnami legacy mirror of the same MinIO server and
> auto-creates the private `shifobook-lab-results` bucket via `MINIO_DEFAULT_BUCKETS`.

## Phase 2 + 3 API

All routes are under `/api/v1`. Money is an integer tiyin decimal string; times are UTC ISO-8601
and slots are generated in `Asia/Tashkent`.

| Method  | Path                                 | Auth        | Purpose                                            |
| ------- | ------------------------------------ | ----------- | -------------------------------------------------- |
| `GET`   | `/health`                            | Public      | PostgreSQL + Redis + private object storage        |
| `POST`  | `/auth/telegram`                     | Public      | Verify Telegram `initData` HMAC-SHA256             |
| `POST`  | `/auth/otp/send`                     | Public      | Eskiz.uz SMS OTP (Redis rate limit)                |
| `POST`  | `/auth/otp/verify`                   | Public      | Verify OTP, issue JWTs, optionally link Telegram   |
| `POST`  | `/auth/refresh`                      | Cookie/body | Rotate a one-time refresh token                    |
| `POST`  | `/auth/logout`                       | Public      | Revoke refresh token + clear cookie                |
| `GET`   | `/auth/me`                           | Bearer      | Current user                                       |
| `GET`   | `/doctors/search`                    | Public      | Filters + up to 6 live slots per doctor (batch)    |
| `GET`   | `/doctors/:id/slots?date=YYYY-MM-DD` | Public      | Full slot list for one Tashkent day                |
| `POST`  | `/appointments`                      | Patient     | AT_CLINIC or Payme/Click hold + checkout URL       |
| `GET`   | `/appointments/my`                   | Patient     | Upcoming and past bookings                         |
| `PATCH` | `/appointments/:id/reschedule`       | Patient     | Atomic move (>4 h before the visit)                |
| `POST`  | `/appointments/:id/cancel`           | Patient     | Cancel + free slot + policy refund                 |
| `POST`  | `/waitlist`                          | Patient     | Alert when a slot opens for a doctor/date          |
| `POST`  | `/webhooks/payme`                    | Public      | Payme JSON-RPC 2.0 (Basic auth, idempotent)        |
| `POST`  | `/webhooks/click`                    | Public      | Click Prepare/Complete (MD5 sign, exact UZS→tiyin) |
| `POST`  | `/clinic/labs/upload`                | Staff       | Private PDF upload (2-factor patient match)        |
| `GET`   | `/labs/my`                           | Patient     | Own lab results                                    |
| `GET`   | `/labs/:id/download`                 | Patient     | Fresh 60-second presigned URL                      |
| `POST`  | `/reviews`                           | Patient     | Review only after a `COMPLETED` visit              |
| `GET`   | `/doctors/:id/reviews`               | Public      | Verified reviews                                   |
| `POST`  | `/telegram/webhook`                  | Public      | Bot update handler (secret-token verified)         |

Late provider webhooks are handled safely: if a hold expired but the slot is still free the booking
is re-confirmed, otherwise the payment is refunded 100% and a rebook notice is sent. Booking
invariants are enforced by Redis + the PostgreSQL partial unique index `uniq_active_doctor_slot`.

```bash
curl 'http://localhost:4000/api/v1/doctors/search?specialty=dentist&sort=nearest'
curl 'http://localhost:4000/api/v1/doctors/<doctorId>/slots?date=2026-12-14'

curl -X POST http://localhost:4000/api/v1/auth/otp/send \
  -H 'content-type: application/json' \
  -d '{"phone":"+998901234567","language":"UZ"}'
```

Local auth notes:

- In development, `POST /auth/otp/send` returns a `devCode` and never calls Eskiz.uz.
- Browser testing outside Telegram can send `x-telegram-dev-secret` (matching
  `TELEGRAM_DEV_MOCK_SECRET`) and `x-telegram-dev-user` (`{"id":900000001,"firstName":"Dev"}`)
  to `POST /auth/telegram`. The fallback is impossible when `NODE_ENV=production`.
- Refresh tokens are one-time-use (`jti` in Redis), revoked on logout, and delivered as an
  HttpOnly cookie scoped to `/api/v1/auth`.

```bash
pnpm db:studio                # Prisma Studio
pnpm test                     # Jest e2e: concurrency, webhooks, labs, health
```

The test suite runs against the local Docker Postgres/Redis/MinIO. It disables BullMQ consumers and
real Telegram sends via `JOBS_WORKERS_ENABLED=false` / `TELEGRAM_SEND_ENABLED=false`.

## Layout

```
apps/api              NestJS API + Prisma schema, migrations, seed (Phase 1+)
apps/patient-web      SEO web + Telegram Mini App (Phase 4)
apps/clinic-portal    Clinic receptionist & doctor portal (Phase 5)
packages/shared       Zod DTOs, Tashkent catalog, currency & timezone helpers
```

## Non-negotiables

Money is stored in **tiyin** (`BIGINT`, 1 UZS = 100 tiyin). Timestamps are stored in **UTC** and
rendered in **Asia/Tashkent (UTC+5)**. Slot booking is protected by a Redis lock **and** the
`uniq_active_doctor_slot` partial unique index. Lab PDFs live in a private bucket behind 60-second
presigned URLs. No ad pixels on patient health routes.

Agent rules live in `CLAUDE.md`, `.claude/skills/`, and `.cursor/rules/`.
