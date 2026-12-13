---
name: healthtech-security-skill
description: ShifoBook privacy and security rules — non-sequential IDs, RBAC + BOLA ownership, private lab PDFs with 60s presigned URLs, 2-factor patient matching, OTP rate limits, no ad pixels on health routes, secret handling. Use for auth, labs, clinic portal, API guards, and any patient data access.
---

# healthtech-security-skill

## 1. Identity & authorization

- Primary keys: Prisma `@default(cuid())`, never auto-increment or timestamps. Never expose internal
  file keys, S3 paths, or provider payloads to patients.
- JWT access token 15 min + HttpOnly `SameSite=Lax` refresh cookie 30 days. Refresh rotation with
  reuse detection. No tokens in `localStorage` for the clinic portal.
- Roles: `PATIENT`, `CLINIC_ADMIN`, `RECEPTIONIST`, `DOCTOR`, `SUPER_ADMIN`.
  - `PATIENT` → only their own appointments, labs, reviews, waitlists, wallets.
  - Clinic staff → only rows where `clinicId = user.clinicId`; `DOCTOR` additionally only own
    schedule/appointments where applicable.
  - `SUPER_ADMIN` → explicit, audited actions only; no silent cross-tenant reads in normal endpoints.
- **BOLA checks in the query, not after it**:
  ```ts
  const appointment = await prisma.appointment.findFirst({
    where: { id, patientId: currentUser.id }, // ownership predicate
  });
  if (!appointment) throw new NotFoundException(); // 404, do not reveal existence
  ```
  For clinic staff use `{ id, clinicId: currentUser.clinicId }`.
- Never accept `patientId` from the client for “my” endpoints; derive it from the JWT.
- Clinic staff invitations and role changes are `CLINIC_ADMIN`-only, validated against the same
  `clinicId`; `SUPER_ADMIN` can create clinics.
- Rate limit auth endpoints: OTP send/verify, Telegram initData, refresh. Use Redis counters keyed by
  phone + IP; return 429 with `Retry-After`.

## 2. OTP & SMS (Eskiz.uz)

- 6-digit OTP, Redis TTL **180 s**, max **3 attempts / 10 min** per phone (+ IP). On success delete
  the key; never allow reuse.
- Store only `hash(otp)` if possible; never log the code or the SMS payload.
- Eskiz token refresh every 20 days; on 5xx fall back to PlayMobile. Timeouts + circuit breaker.
- Normalize phone numbers to E.164 (`+998…`); reject duplicates and invalid prefixes early.
- Do not reveal whether a phone is registered (use the same response for send).

## 3. Lab PDF pipeline (strict)

1. `POST /clinic/labs/upload` — multipart, max **15 MB**, validate `%PDF-` magic bytes and MIME
   `application/pdf`; reject anything else.
2. Staff must confirm **patient phone AND booking code** (or a full-name confirmation modal) before
   publishing. Wrong-patient prevention is a hard requirement.
3. Store in a **private** S3/R2/MinIO bucket with SSE; key is random (`labs/{patientId}/{cuid}.pdf`),
   never derived from phone/name. No public ACL, no CDN public path.
4. Download: `GET /labs/:id/download` verifies `patientId = currentUser.id`, then returns a
   **60-second presigned GET URL** (`S3_PRESIGN_EXPIRES_SECONDS=60`). Do not stream the object through
   the API by default.
5. Telegram push: send the document via bot API (or a short-lived presigned link); delete the local
   temp file immediately; mark `pushedToTg`.
6. Inline viewer must request a fresh presigned URL on each open; never cache PDFs in service workers
   or localStorage.

## 4. Privacy & marketing guardrails

- **Zero third-party ad pixels** (Meta/Facebook, Yandex Metrica ads, Outbrain, TikTok, etc.) on
  `/book`, `/bookings`, `/labs`, `/profile`, checkout, or any authenticated health route. No
  `fbq`, `ym`, or ad-network scripts in those layouts. Analytics must be first-party/PostHog with no
  PHI (no phone, name, symptoms, lab titles, free text, exact address).
- Sentry: scrub PII/PHI (`beforeSend` removes request bodies on health routes, phone numbers, names,
  tokens). Do not attach lab PDFs or initData.
- Access logs store IDs and route templates, not query strings containing health data.
- Cookie banner is not an excuse: no ad/analytics pixel may fire before consent, and none on health
  routes regardless of consent.
- Data residency: primary Postgres/Redis/PDF storage inside Uzbekistan. Backups encrypted (`pg_dump`
  - age/KMS) and stored in-country. No foreign-only single point of failure.

## 5. Infrastructure hardening

- Helmet, strict CORS allowlist (`PATIENT_APP_URL`, `CLINIC_PORTAL_URL`, Telegram origins), CSRF
  protection for cookie-auth portal mutations (`SameSite` + double-submit token).
- Validation: global Zod pipe with `whitelist` behavior; reject unknown fields on money/booking.
- Uploads: virus scan hook (ClamAV) before publish in production; size + page limits.
- Webhooks (Payme/Click/Telegram) are public but authenticated by signature/secret; rate-limit by IP
  and never trust body amounts without DB comparison.
- Seatbelt for enumeration: `404` on foreign IDs, no sequential IDs in URLs/QR codes.
- Secrets: `.env` only for local; production uses managed secrets. Rotate JWT/PAYME/CLICK/BOT tokens
  on exposure. Never commit `apps/*/.env`.
- Health endpoint `GET /api/v1/health` checks Postgres, Redis, S3; graceful shutdown on SIGTERM.

## 6. Definition of done for data-touching code

1. Ownership predicate present on every read/write.
2. No `patientId`, `clinicId`, or role taken from request body for authorization.
3. Lab/PDF paths use private bucket + 60 s presigned URL + `%PDF-` validation + 15 MB cap.
4. OTP endpoints rate-limited; OTP/JWT never logged.
5. No ad pixel or PHI in analytics/Sentry on health routes.
6. RBAC tests: patient A cannot read patient B; clinic A cannot read clinic B; receptionist cannot
   switch clinics.
