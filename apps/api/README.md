# ShifoBook - Local Startup Commands

## Prerequisites

- Docker Desktop (for PostgreSQL, Redis, MinIO)
- Node.js >= 20
- pnpm >= 9

## Installation

```bash
# Install dependencies
pnpm install

# Start infrastructure
docker compose up -d

# Wait for services to be ready
# PostgreSQL: port 5432
# Redis: port 6379
# MinIO: port 9000

# Run migrations
pnpm db:migrate

# Seed database with sample data
pnpm db:seed

# Start the API server
pnpm dev

# The API will be available at http://localhost:3000/api/v1
```

## API Endpoints

| Method & Path | Auth | Description |
|---|---|---|
| `GET /api/v1/health` | Public | PostgreSQL + Redis + S3 check |
| `GET /api/v1/doctors/search` | Public | Filter doctors by specialty, district, metro, date, price, sort |
| `GET /api/v1/doctors/:id` | Public | Full profile with 7-day slots |
| `POST /api/v1/appointments` | Patient | Create booking (At-clinic or Payme/Click hold) |
| `GET /api/v1/appointments/my` | Patient | Upcoming & past bookings |
| `PATCH /api/v1/appointments/:id/reschedule` | Patient | Atomic move to new slot (>4h before visit) |
| `POST /api/v1/appointments/:id/cancel` | Patient | Cancel; refund if paid & >4h before visit |
| `POST /api/v1/waitlist` | Patient | Subscribe to slot opening alert |
| `GET /api/v1/labs/my` | Patient | List lab results |
| `GET /api/v1/labs/:id/download` | Patient | 60s presigned S3 download URL |
| `POST /api/v1/triage/recommend` | Public | Maps symptoms to specialty (non-diagnostic) |
| `POST /api/v1/webhooks/payme` | Public | Payme JSON-RPC 2.0 webhook |
| `POST /api/v1/webhooks/click` | Public | Click Shop API prepare/complete |

## Telegram Bot

```
- /start: Greets user, sends inline web_app button
- /staff: Staff auth, shows /today queue
- Booking confirmation push: Card with code, doctor, map
- 24h & 2h reminders: 3 inline callback buttons
- Waitlist alert: Instant Telegram alert on cancellation
- 6-month recall: Triggered on COMPLETED visits
```

## Payment Webhooks

### Payme (`POST /api/v1/webhooks/payme`)
- Verify `Authorization: Basic ...` against `PAYME_SECRET_KEY`
- Support: `CheckPerformTransaction`, `CreateTransaction`, `PerformTransaction`, `CancelTransaction`, `CheckTransaction`

### Click (`POST /api/v1/webhooks/click`)
- Verify MD5 signature: `click_trans_id + service_id + SECRET_KEY + merchant_trans_id + amount + action + sign_time`
- On `action=1` with `error=0`: mark `Appointment` `CONFIRMED` and `PAID`
- Full-refund-only rule: No partial refunds on Click

## Production Risk Mitigation

| Risk Area | Control |
|---|---|
| Double-Booking | Redis `lock:slot` + PostgreSQL `uniq_active_doctor_slot` partial unique index |
| Late Webhooks | Auto-recovery: if PerformTransaction arrives on EXPIRED booking and slot free, re-confirm atomically |
| Wrong-Patient Lab PDF | 2-factor match (Phone + Booking Code or Full Name), `%PDF-` magic bytes, 15MB cap, SSE at rest, 60s presigned URLs |
| SMS/Bot Outages | Auto-refresh Eskiz token every 20 days, throttle to <=25 msg/sec with 5x exponential retry |
| Zero-Downtime Deploys | `GET /api/v1/health`, NestJS SIGTERM graceful shutdown, daily encrypted `pg_dump` backups, Sentry fatal alerts to Founder Telegram |
