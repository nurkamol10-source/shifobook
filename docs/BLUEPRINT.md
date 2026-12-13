# ShifoBook — Complete Engineering & Product Blueprint (Uzbekistan Real-Time Clinic & Lab Booking Platform)

> **Purpose of this document:** This is a self-contained, unambiguous technical specification for an AI coding agent or engineering team to build the entire **ShifoBook** platform (Patient Web + Telegram Mini App, Clinic Admin Portal, Backend API, Payment Integrations, and Telegram Bot) without requiring follow-up clarification.

## 0. AI Agent Self-Bootstrap (Execute Before Writing App Code)

> **Instructions for Coding AI:** Before scaffolding any application code, you MUST create your own local skill/rule files and MCP config template inside the repository so every subsequent phase automatically follows these domain rules.

### 0.1 Self-Created Agent Skills & Rules (`CLAUDE.md` + `.cursor/rules/` + `.claude/skills/`)

Create `CLAUDE.md` at the repo root and individual rule/skill files under `.cursor/rules/` (`.mdc`) and `.claude/skills/` (`.md`) covering these 7 mandatory skills:

1. **`uz-payments-skill`:** Store all money in **tiyin (`BigInt`)** (1 UZS = 100 tiyin), never `float`. Implement Payme JSON-RPC 2.0 (`CheckPerformTransaction`, `CreateTransaction`, `PerformTransaction`, `CancelTransaction`, `CheckTransaction`) and Click MD5 (`prepare`, `complete`) with strict idempotency.

2. **`telegram-miniapp-skill`:** Use `@telegram-apps/sdk-react` native `MainButton`, `BackButton`, `HapticFeedback`, `initData` HMAC-SHA256 verification, `colorScheme` Dark/Light sync, and a `NODE_ENV=development` mock Telegram user fallback for browser testing.

3. **`slot-concurrency-skill`:** Store DB timestamps in UTC and convert to **`Asia/Tashkent` (UTC+5)** for slot generation and reminders. Always acquire Redis `lock:slot:{doctorId}:{slotStartAt}` (10s TTL) + enforce Postgres `uniq_active_doctor_slot` partial unique index + 10-min `PENDING_PAYMENT` expiry job + `WaitlistEntry` alerts.

4. **`bilingual-ui-skill`:** Use `next-intl` translation keys for **Uzbek (Latin), Russian, and English** (zero hardcoded UI strings), `font-variant-numeric: tabular-nums` on all UZS prices/times, and full Light/Dark mode parity.

5. **`healthtech-security-skill`:** Private S3/R2 buckets with 60s presigned URLs for Lab PDFs, strict NestJS RBAC + BOLA ownership checks (`WHERE patientId = currentUser.id`, non-sequential `cuid()` IDs), Redis rate-limiting on Eskiz.uz SMS OTP, and **zero third-party ad pixels (Meta/Yandex/Outbrain)** on `/book`, `/bookings`, or `/labs`.

6. **`seo-schema-skill` (Cherry on Top):** Inject `Schema.org` JSON-LD (`MedicalClinic`, `Physician`, `MedicalProcedure`) and dynamic Uzbek/Russian OpenGraph/meta tags on every doctor and clinic page to rank for local Google searches (e.g., *"MRT narxi Toshkent"*, *"Stomatolog Chilonzor"*).

7. **`analytics-funnel-skill` (Cherry on Top):** Emit structured funnel events (`search_executed`, `slot_tapped`, `checkout_started`, `payment_method_selected`, `booking_confirmed`, `lab_pdf_opened`) via a lightweight analytics wrapper (PostHog-compatible, no-op in dev if key is absent).

### 0.2 IDE MCP Configuration Template (`.cursor/mcp.json` & `.mcp.json`)

Generate `.cursor/mcp.json` (and `.mcp.json` for Claude Code) with pre-wired entries for **Context7** (live Next.js 15 / Tailwind v4 / Prisma / grammY docs), **PostgreSQL**, **Redis**, **Playwright**, **shadcn/ui**, and **Sentry** using placeholder env vars so the user only needs to enable them in their IDE settings.

## 1. Product Vision, Market Positioning & UX Guardrails

**ShifoBook** is a real-time private healthcare appointment, diagnostic booking, and digital lab-results platform for Uzbekistan (launching in **Tashkent**, scaling to Samarkand and Fergana).

### 1.1 Why Existing Solutions Fail & What We Copy vs. Avoid

| Benchmark App | What We Copy (Strengths) | Mistakes We Strictly Forbid (Anti-Patterns) | 
| ----- | ----- | ----- | 
| **Zocdoc (US)** | Search-first home (`Specialty + Metro/District + Date`), **live clickable time-slot pills directly on search cards**, 3-tap booking flow, and a Clinic Calendar with an **Appointments vs. Availability** toggle. | **Never charge clinics for `NO_SHOW` bookings** (a major source of doctor backlash against Zocdoc), **never charge commission on a clinic's own direct QR/link bookings**, and **never hide sponsored rankings** (always label paid slots `Reklama`). | 
| **Doctolib (Europe)** | Centralized **Patient Lab & Document Vault** (PDF results & visit history), calm medical trust aesthetic, and interactive 1-tap Confirm/Reschedule reminders. | **Never send health/booking data to Facebook/Yandex/Outbrain ad pixels** (Doctolib faced GDPR investigations for this), **never use sequential IDs** (prevents BOLA enumeration leaks), and send clinics an **08:00 AM Telegram backup schedule** so calendar outages never halt reception. | 
| **Uzum Market (UZ)** | Instant **Uzbek / Russian** language switching, clean card hierarchy, location/pickup-first filtering, and localized review translation. | **No post-payment time changes** (if a slot is booked, it is locked); **mandatory Dark Mode** from day one (a top user complaint in Uzum reviews); **no >24h support black holes** (automated Telegram support bot + instant cancellation). | 
| **Click / Payme (UZ)** | Frictionless **phone-number + SMS OTP** or **1-tap Telegram auth**; zero password fatigue; native Uzcard/Humo checkout. | **No super-app bloat**, **no 4-hour delayed payment history** (receipts must appear instantly), and **never attempt partial refunds on Click** (Click only supports full-amount cancellations). | 
| **Yandex Go (UZ)** | Fast map-based discovery, live ETAs, and clear district/address pinning. | **No single-point foreign server dependency** (Yandex Go suffered a major Oct 2026 Uzbekistan outage due to foreign data-center failures while locally hosted MyTaxi stayed online). Host primary DB & medical data inside Uzbekistan. | 
| **Med24.uz (UZ)** | Comprehensive Tashkent district/metro taxonomy and Uzbek/Russian medical specialty catalog. | **No manual callback forms** ("leave your number and wait for a call") and **no "price on request"**—every listed service must have a fixed UZS price or clear min–max range. | 

## 2. Tech Stack & Monorepo Architecture

Use a **pnpm + Turborepo** monorepo so types, Zod validation schemas, and i18n dictionaries are shared across all apps.

### 2.1 Core Technology Choices

* **Package Manager & Monorepo:** `pnpm@9` + `turbo@2`

* **Patient App (`apps/patient-web`):** Next.js 15 (App Router, TypeScript), Tailwind CSS v4, `shadcn/ui`, `@telegram-apps/sdk-react`, `next-intl` (`uz`, `ru`, `en`), `lucide-react`, TanStack Query v5.

* **Clinic Portal (`apps/clinic-portal`):** Next.js 15 (App Router, TypeScript), Tailwind CSS v4, `shadcn/ui`, TanStack Table, custom week/day slot grid.

* **Backend API & Worker (`apps/api`):** NestJS 10 (TypeScript), Prisma ORM 5, PostgreSQL 16, Redis 7, BullMQ (background jobs), `grammy` (Telegram Bot), `@aws-sdk/client-s3` (Cloudflare R2 / MinIO for encrypted Lab PDFs).

* **Shared Package (`packages/shared`):** Zod schemas, TypeScript DTOs, Uzbek/Russian/English medical specialty constants, Tashkent district & metro station enums.

* **Timezone Standard:** Store all timestamps in **UTC (`timestamptz`)** in PostgreSQL; convert and display in **`Asia/Tashkent` (UTC+5)** across all UIs and reminders.

* **Hosting & Data Residency Standard (Anti-Outage + Legal Compliance):** Host primary PostgreSQL, Redis, and encrypted Lab PDF storage inside **Uzbekistan** (e.g., Tashkent data center / local VPS) to comply with Uzbek personal health data residency laws and prevent foreign-datacenter outages.

* **Currency Standard:** Store all money in **tiyin** (`BIGINT`, 1 UZS = 100 tiyin) to avoid floating-point errors and match Payme's native API format. Format in UI as `150 000 so'm` (`uz`) / `150 000 сум` (`ru`).

### 2.2 Directory Structure

```
shifobook/
├── package.json
├── turbo.json
├── docker-compose.yml              # Postgres 16, Redis 7, MinIO (local S3)
├── packages/
│   └── shared/
│       ├── src/
│       │   ├── constants/          # Tashkent districts, metro stations, specialties
│       │   ├── schemas/            # Zod DTOs for auth, search, booking, payments
│       │   └── utils/              # UZS currency formatter, Asia/Tashkent date helpers
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── seed.ts             # Realistic Tashkent clinics, doctors, slots
│   │   └── src/
│   │       ├── modules/
│   │       │   ├── auth/           # Telegram initData + Eskiz.uz SMS OTP + JWT
│   │       │   ├── clinics/        # Clinic & branch management
│   │       │   ├── doctors/        # Search, profiles, schedule rules, live slot engine
│   │       │   ├── appointments/   # Booking, Redis 10-min lock, cancel, reschedule
│   │       │   ├── payments/       # Payme JSON-RPC 2.0 + Click prepare/complete
│   │       │   ├── labs/           # S3/R2 PDF upload, presigned URLs, Telegram push
│   │       │   ├── reviews/        # Verified post-visit reviews
│   │       │   ├── telegram/       # Grammy bot + inline interactive reminders
│   │       │   └── jobs/           # BullMQ queues (reminders, lock expiry, waitlist)
│   ├── patient-web/                # Next.js 15 (SEO Web + Telegram Mini App)
│   └── clinic-portal/              # Next.js 15 (Clinic Receptionist & Doctor Dashboard)





```

## 3. Design System & UI/UX Specification

### 3.1 Visual Tokens (Light & Dark Mode Mandatory)

Support system preference + manual 1-tap toggle (`light` / `dark`), plus automatic sync with `window.Telegram.WebApp.colorScheme` when opened inside Telegram.

| Token | Light Mode | Dark Mode | Usage | 
| ----- | ----- | ----- | ----- | 
| `--bg-canvas` | `#F8FAFC` | `#0B1120` | App background | 
| `--bg-surface` | `#FFFFFF` | `#111827` | Cards, bottom sheets, modals | 
| `--bg-subtle` | `#F1F5F9` | `#1E293B` | Input fills, unselected pills | 
| `--text-primary` | `#0F172A` | `#F8FAFC` | Headings, doctor names, prices | 
| `--text-secondary` | `#475569` | `#94A3B8` | Specialties, addresses, metadata | 
| `--brand-primary` | `#0D9488` | `#14B8A6` | Primary CTAs, active slot pills, verified badge | 
| `--brand-hover` | `#0F766E` | `#2DD4BF` | Hover/pressed states | 
| `--status-success` | `#16A34A` | `#22C55E` | Confirmed booking, ready lab result | 
| `--status-warning` | `#D97706` | `#F59E0B` | Pending payment hold (10-min timer) | 
| `--status-danger` | `#DC2626` | `#EF4444` | Cancelled, error, slot unavailable | 
| `--border-subtle` | `#E2E8F0` | `#1F2937` | Card borders, dividers | 

* **Typography:** `Plus Jakarta Sans` for headings, `Inter` for body and tabular numbers (`font-variant-numeric: tabular-nums` on all UZS prices and time slots). Both support Latin and Cyrillic scripts cleanly.

* **Touch Targets:** Minimum `44px` height on all mobile buttons and time-slot pills.

### 3.2 Patient App Screens (`apps/patient-web`)

1. **Home / Discovery (`/`)**

   * Top bar: City/District selector (`Toshkent` + districts), Language switcher (`O'z` | `Ru` | `En`), Dark/Light toggle.

   * Hero Search Card: Single unified search input ("Shifokor, mutaxassislik yoki tahlil..." / "Врач, специальность или анализ...") + Quick date chips (`Bugun`, `Ertaga`, `Istalgan kun`).

   * **AI Symptom Triage Bar:** Optional 1-line Uzbek/Russian input ("Simptomlaringizni yozing...") that maps symptoms to the right specialty (with a standard non-diagnostic disclaimer) and shows matching doctors with live slots today.

   * Category Grid (2x4 icons): Stomatologiya, UZI & MRT, Kardiologiya, Pediatriya, Ginekologiya, Terapevt, Tahlillar (Labs), LOR.

   * "Eng yaqin bo'sh vaqtlar" (Earliest available today) horizontal card carousel.

2. **Search Results (`/search`)**

   * Sticky horizontal filter bar: Metro station / District, Max Price (UZS), "Bugun bo'sh" (Available today), "Karta bilan to'lov" (Online Payme/Click), Sort (`Eng yaqin vaqt`, `Arzonroq`, `Reyting`).

   * **Doctor/Service Card (Zocdoc Pattern):** Avatar + Verified Checkmark, Name, Specialty, Years of experience, Clinic name + Metro station + distance, Star rating (`4.9 · 42 sharh`), **Fixed Price (`180 000 so'm`)**, and **up to 6 live clickable time-slot pills** for Today/Tomorrow right on the card (e.g., `14:00`, `14:30`, `16:00`, `Barchasi ->`). Clicking a time-slot pill goes straight to Step 2 of booking.

3. **Doctor & Clinic Profile (`/doctors/[id]`)**

   * Sticky summary header, verified credentials & bio, clinic map link (Yandex Maps / Google Maps deep link), transparent service price list (Initial consultation, Follow-up, Ultrasound, etc.), full 7-day slot picker, and verified patient reviews (auto-tagged with the service booked).

4. **3-Tap Booking Checkout (`/book`)**

   * **Step 1:** Confirm Doctor, Service, Date/Time, and Exact Price (`180 000 so'm`). Option to book for Self or Family Member (Name + Phone).

   * **Step 2:** Choose Payment Method:

     * *Pay Online Now (Payme / Click)* — 10-minute slot hold countdown timer; instant confirmed status.

     * *BNPL Installments (Uzum Nasiya / Alif):* Automatically shown for high-ticket procedures (>= 1,000,000 UZS, e.g., dental implants, LASIK) with monthly split preview.

     * *Corporate Health Wallet:* Auto-detected if the user's phone belongs to an active B2B company plan.

     * *Home-Visit Lab Toggle ("Uyga chaqirish"):* Available on eligible lab/checkup bookings—captures home address/pin and adds the transparent nurse dispatch fee.

     * *Pay at Clinic* — SMS/Telegram OTP verification required; slot confirmed immediately.

   * **Step 3:** Confirmation Screen with QR check-in code, clinic address + Yandex Maps button, and "Add to Calendar" / "Open in Telegram".

5. **My Bookings (`/bookings`)**

   * Tabs: `Kutilmoqda` (Upcoming) and `Tarix` (Past/Cancelled).

   * Each upcoming card has **1-tap Reschedule** and **Cancel** buttons (showing clear policy: 100% free cancellation/refund up to 4 hours before visit).

   * If a desired time is full, users can tap **"Bo'sh joy chiqsa xabar bering" (Join Waitlist)** on a doctor's profile.

6. **Lab Results Vault (`/labs`)**

   * Chronological list of diagnostic/lab PDFs uploaded by partner clinics.

   * Displays Clinic Name, Test Name, Date, Status (`Tayyor` / `Kutilmoqda`), inline PDF preview, Download button, and "Send PDF to my Telegram" button.

7. **Profile (`/profile`)**

   * Phone number, Saved Family Members, Language preference, Dark mode toggle, Support Telegram Bot link.

### 3.3 Clinic Admin Portal Screens (`apps/clinic-portal`)

1. **Auth (`/login`):** Staff email/phone + password with role-based access (`CLINIC_ADMIN`, `RECEPTIONIST`, `DOCTOR`).

2. **Today's Queue (`/dashboard`):** Live list of today's appointments sorted by time. Status pills: `CONFIRMED`, `CHECKED_IN`, `COMPLETED`, `NO_SHOW`, `CANCELLED`. 1-click check-in and completion buttons.

3. **Schedule & Availability Calendar (`/calendar` — Zocdoc Pattern):**

   * Top toggle: **Appointments View** vs. **Edit Availability View**.

   * Filter by Doctor and Branch.

   * Receptionists can drag/click to block lunch breaks, vacations, or emergency slots in real time (immediately removes those slots from Patient search).

4. **Doctors & Fixed Pricing (`/doctors`):** Add/edit doctors, assign specialties, set **mandatory fixed UZS prices** per service (validation blocks saving if price is 0 or empty), and configure recurring weekly schedules (`Mon–Sat 09:00–17:00`, slot duration `20` or `30` min).

5. **Lab Results Uploader (`/labs`):** Search patient by phone or booking ID, upload PDF (max 15MB), enter test title, and click "Publish to Patient" (instantly stores in S3/R2 and pushes encrypted link/file via Telegram Bot).

6. **Analytics & Settlements (`/analytics`):** Monthly booking volume, no-show rate, online vs. at-clinic payments, and platform commission statement.

## 4. Database Schema (PostgreSQL + Prisma)

Write this exact schema to `apps/api/prisma/schema.prisma`.

```
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum UserRole {
  PATIENT
  CLINIC_ADMIN
  RECEPTIONIST
  DOCTOR
  SUPER_ADMIN
}

enum Language {
  UZ
  RU
  EN
}

enum AppointmentStatus {
  PENDING_PAYMENT   // 10-min hold while paying via Payme/Click
  CONFIRMED
  CHECKED_IN
  COMPLETED
  CANCELLED_BY_PATIENT
  CANCELLED_BY_CLINIC
  NO_SHOW
  EXPIRED           // Unpaid hold expired after 10 mins
}

enum PaymentProvider {
  AT_CLINIC
  PAYME
  CLICK
  UZUM_NASIYA
  ALIF_NASIYA
  CORPORATE_WALLET
}

enum VisitType {
  IN_CLINIC
  HOME_VISIT
}

enum PaymentStatus {
  UNPAID
  PENDING
  PAID
  REFUNDED
  FAILED
}

model User {
  id            String    @id @default(cuid())
  phone         String    @unique // Format: +998901234567
  telegramId    String?   @unique
  fullName      String
  role          UserRole  @default(PATIENT)
  language      Language  @default(UZ)
  clinicId      String?
  clinic        Clinic?   @relation(fields: [clinicId], references: [id])
  appointments  Appointment[]
  labResults    LabResult[]
  reviews       Review[]
  waitlists     WaitlistEntry[]
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
}

model Clinic {
  id            String         @id @default(cuid())
  nameUz        String
  nameRu        String
  slug          String         @unique
  logoUrl       String?
  isVerified    Boolean        @default(false)
  isActive      Boolean        @default(true)
  commissionBps Int            @default(1000) // 1000 bps = 10.00%
  branches      ClinicBranch[]
  doctors       Doctor[]
  staff         User[]
  appointments  Appointment[]
  labResults    LabResult[]
  createdAt     DateTime       @default(now())
}

model ClinicBranch {
  id           String    @id @default(cuid())
  clinicId     String
  clinic       Clinic    @relation(fields: [clinicId], references: [id], onDelete: Cascade)
  nameUz       String
  nameRu       String
  city         String    @default("Tashkent")
  district     String    // e.g., "Chilonzor", "Yunusobod", "Mirzo Ulugbek"
  metroStation String?   // e.g., "Novza", "Oybek"
  addressUz    String
  addressRu    String
  lat          Float
  lng          Float
  phone        String
  doctors      Doctor[]
  appointments Appointment[]
}

model Doctor {
  id                String               @id @default(cuid())
  clinicId          String
  clinic            Clinic               @relation(fields: [clinicId], references: [id], onDelete: Cascade)
  branchId          String
  branch            ClinicBranch         @relation(fields: [branchId], references: [id])
  fullName          String
  avatarUrl         String?
  specialtySlug     String               // e.g., "dentist", "cardiologist", "ultrasound"
  experienceYears   Int
  bioUz             String
  bioRu             String
  slotDurationMin   Int                  @default(30)
  ratingAvg         Float                @default(5.0)
  reviewCount       Int                  @default(0)
  isActive          Boolean              @default(true)
  services          DoctorService[]
  scheduleRules     DoctorScheduleRule[]
  blockedSlots      BlockedSlot[]
  appointments      Appointment[]
  reviews           Review[]
  waitlists         WaitlistEntry[]
}

model DoctorService {
  id           String        @id @default(cuid())
  doctorId     String
  doctor       Doctor        @relation(fields: [doctorId], references: [id], onDelete: Cascade)
  nameUz       String
  nameRu       String
  priceTiyin           BigInt        // Mandatory > 0; 150,000 UZS = 15000000 tiyin
  durationMin          Int           @default(30)
  isPrimary            Boolean       @default(false)
  isHomeVisitAvailable Boolean       @default(false)
  homeVisitFeeTiyin    BigInt?       // Optional nurse dispatch fee
  recallMonths         Int?          // e.g., 6 for dental cleaning / annual checkup
  appointments Appointment[]
}

model DoctorScheduleRule {
  id         String  @id @default(cuid())
  doctorId   String
  doctor     Doctor  @relation(fields: [doctorId], references: [id], onDelete: Cascade)
  dayOfWeek  Int     // 1 = Monday ... 7 = Sunday
  startTime  String  // "09:00" (Asia/Tashkent)
  endTime    String  // "17:00"
  breakStart String? // "13:00"
  breakEnd   String? // "14:00"
  isActive   Boolean @default(true)

  @@unique([doctorId, dayOfWeek])
}

model BlockedSlot {
  id        String   @id @default(cuid())
  doctorId  String
  doctor    Doctor   @relation(fields: [doctorId], references: [id], onDelete: Cascade)
  startAt   DateTime
  endAt     DateTime
  reason    String?
  createdAt DateTime @default(now())

  @@index([doctorId, startAt, endAt])
}

model Appointment {
  id               String            @id @default(cuid())
  bookingCode      String            @unique // Short human code e.g. "SB-48291"
  acquisitionSource String           @default("MARKETPLACE") // "MARKETPLACE" (commissionable) | "CLINIC_DIRECT" (0% fee)
  commissionCharged Boolean          @default(false) // Only flips true when status === COMPLETED or CHECKED_IN
  patientId        String
  patient          User              @relation(fields: [patientId], references: [id])
  patientName      String            // Supports booking for a family member
  patientPhone     String
  clinicId         String
  clinic           Clinic            @relation(fields: [clinicId], references: [id])
  branchId         String
  branch           ClinicBranch      @relation(fields: [branchId], references: [id])
  doctorId         String
  doctor           Doctor            @relation(fields: [doctorId], references: [id])
  serviceId        String
  service          DoctorService     @relation(fields: [serviceId], references: [id])
  slotStartAt      DateTime
  slotEndAt        DateTime
  visitType        VisitType         @default(IN_CLINIC)
  homeAddress      String?
  homeLat          Float?
  homeLng          Float?
  priceTiyin       BigInt
  status           AppointmentStatus @default(PENDING_PAYMENT)
  paymentProvider  PaymentProvider   @default(AT_CLINIC)
  paymentStatus    PaymentStatus     @default(UNPAID)
  holdExpiresAt    DateTime?
  cancellationNote String?
  paymentTx        PaymentTransaction?
  review           Review?
  createdAt        DateTime          @default(now())
  updatedAt        DateTime          @updatedAt

  @@index([doctorId, slotStartAt])
  @@index([patientId, status])
  @@index([clinicId, slotStartAt])
}

model PaymentTransaction {
  id              String          @id @default(cuid())
  appointmentId   String          @unique
  appointment     Appointment     @relation(fields: [appointmentId], references: [id])
  provider        PaymentProvider
  externalTxId    String?         @unique // Payme trans_id or Click click_trans_id
  amountTiyin     BigInt
  status          PaymentStatus   @default(PENDING)
  rawPayload      Json?
  performedAt     DateTime?
  cancelledAt     DateTime?
  createdAt       DateTime        @default(now())
}

model LabResult {
  id            String   @id @default(cuid())
  patientId     String
  patient       User     @relation(fields: [patientId], references: [id])
  clinicId      String
  clinic        Clinic   @relation(fields: [clinicId], references: [id])
  titleUz       String
  titleRu       String
  s3Key         String   // Private object key in R2/MinIO
  fileSizeBytes Int
  pushedToTg    Boolean  @default(false)
  createdAt     DateTime @default(now())

  @@index([patientId, createdAt])
}

model Review {
  id            String      @id @default(cuid())
  appointmentId String      @unique
  appointment   Appointment @relation(fields: [appointmentId], references: [id])
  patientId     String
  patient       User        @relation(fields: [patientId], references: [id])
  doctorId      String
  doctor        Doctor      @relation(fields: [doctorId], references: [id])
  rating        Int         // 1 to 5
  comment       String?
  isVerified    Boolean     @default(true)
  createdAt     DateTime    @default(now())
}


model CorporateAccount {
  id               String           @id @default(cuid())
  companyName      String
  inn              String           @unique // Uzbekistan tax ID
  isActive         Boolean          @default(true)
  wallets          EmployeeWallet[]
  createdAt        DateTime         @default(now())
}

model EmployeeWallet {
  id              String           @id @default(cuid())
  corporateId     String
  corporate       CorporateAccount @relation(fields: [corporateId], references: [id], onDelete: Cascade)
  phone           String           @unique
  balanceTiyin    BigInt
  monthlyCapTiyin BigInt
  isActive        Boolean          @default(true)
  updatedAt       DateTime         @updatedAt
}

model WaitlistEntry {
  id          String   @id @default(cuid())
  patientId   String
  patient     User     @relation(fields: [patientId], references: [id])
  doctorId    String
  doctor      Doctor   @relation(fields: [doctorId], references: [id])
  targetDate  DateTime // Date user wants an opening
  notified    Boolean  @default(false)
  createdAt   DateTime @default(now())

  @@index([doctorId, targetDate, notified])
}





```

### 4.1 Critical Database Migration Guardrail (Double-Booking Prevention)

In addition to Prisma's generated migration, append a raw SQL **partial unique index** on `Appointment` so two active bookings can never occupy the same doctor and start time simultaneously:

```
CREATE UNIQUE INDEX uniq_active_doctor_slot
ON "Appointment" ("doctorId", "slotStartAt")
WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED');





```

## 5. Backend API & Integration Specifications

### 5.1 Authentication & Security

* **Telegram Mini App Auth (`POST /api/v1/auth/telegram`):** Accepts `initData` string from `Telegram.WebApp.initData`. Verify HMAC-SHA256 signature using `BOT_TOKEN` per Telegram's official spec (`WebAppData` key). Upsert `User` by `telegramId`; if phone is not yet linked, prompt `Telegram.WebApp.requestContact()` or SMS OTP.

* **SMS OTP Auth (`POST /api/v1/auth/otp/send` & `/verify`):** Integrate **Eskiz.uz** (`notify.eskiz.uz/api`). Store 6-digit OTP in Redis with 180s TTL and max 3 attempts per 10 minutes. Return short-lived JWT (`15m`) + HttpOnly refresh cookie (`30d`).

### 5.2 Live Slot Generation Algorithm (`GET /api/v1/doctors/:id/slots?date=YYYY-MM-DD`)

1. Convert `date` in `Asia/Tashkent` to start/end UTC bounds.

2. Fetch `DoctorScheduleRule` for that `dayOfWeek`. If none or inactive, return `[]`.

3. Generate candidate slots stepping by `slotDurationMin`, skipping `[breakStart, breakEnd]` and any slots in the past (add +30 min buffer from `now()`).

4. Subtract intervals overlapping `BlockedSlot` records.

5. Subtract intervals overlapping `Appointment` records with status in `['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED']` (and ignore `PENDING_PAYMENT` if `holdExpiresAt < now()`).

6. Return array of `{ startAt, endAt, displayTime: "14:30", available: true }`.

### 5.3 Booking & Concurrency Flow (`POST /api/v1/appointments`)

1. Acquire Redis distributed lock `lock:slot:${doctorId}:${slotStartAt}` (TTL 10 seconds).

2. Re-verify slot availability in DB inside an atomic check.

3. If `paymentProvider === 'AT_CLINIC'`, create `Appointment` with `status = 'CONFIRMED'`, `paymentStatus = 'UNPAID'`. Enqueue 24h and 2h Telegram/SMS reminder jobs in BullMQ.

4. If `paymentProvider` is `'PAYME'` or `'CLICK'`, create `Appointment` with `status = 'PENDING_PAYMENT'`, `holdExpiresAt = now() + 10 minutes`. Enqueue a delayed BullMQ `slot_lock_expiry` job for 10 minutes later (which sets status to `EXPIRED` if still unpaid and notifies any `WaitlistEntry`). Return the generated Payme/Click checkout URL.

### 5.4 Payme & Click Webhook Contracts

* **Payme (`POST /api/v1/webhooks/payme`):** Implement Payme Merchant API JSON-RPC 2.0:

  * Verify `Authorization: Basic ...` header against `PAYME_SECRET_KEY`.

  * Support methods: `CheckPerformTransaction` (verify appointment exists, is `PENDING_PAYMENT`, and `amount === priceTiyin`), `CreateTransaction`, `PerformTransaction` (mark `Appointment.status = 'CONFIRMED'`, `paymentStatus = 'PAID'`, send Telegram confirmation), `CancelTransaction` (mark `REFUNDED` / `CANCELLED`), `CheckTransaction`.

* **Real-Time Receipt & Refund Guardrails (Anti-Click/Uzum Mistake Rules):**

  * **Instant Payment History:** Immediately upon `PerformTransaction` (Payme) or `complete` (Click), emit a WebSocket/SSE event and write the receipt so `/bookings` updates in <1 second (never a multi-hour delay).

  * **Click Full-Refund-Only Rule:** Click only supports full-amount cancellations within 48 hours and does not support partial refunds. Therefore, home-visit fees and add-ons must be bundled into a single atomic order or refunded in full if cancelled >4 hours before the slot.

  * **Clinic-Fault Protection:** If a clinic cancels or tries to shift a confirmed, paid slot, the system automatically triggers a **100% instant refund** (no manual support ticket) and notifies the patient via Telegram with 1-tap rebooking.

* **Click (`POST /api/v1/webhooks/click`):** Implement Click Shop API `prepare` (`action=0`) and `complete` (`action=1`):

  * Verify MD5 signature (`click_trans_id + service_id + SECRET_KEY + merchant_trans_id + amount + action + sign_time`).

  * On `action=1` with `error=0`, mark `Appointment` `CONFIRMED` and `PAID`.

### 5.5 Core REST Endpoints Summary

| Method & Path | Auth | Purpose | 
| ----- | ----- | ----- | 
| `GET /api/v1/doctors/search` | Public | Filter by `q`, `specialty`, `district`, `metro`, `date`, `maxPrice`, `sort`; returns doctors + next 6 live slots each | 
| `GET /api/v1/doctors/:id` | Public | Full profile, services, branches, 7-day slots, verified reviews | 
| `POST /api/v1/appointments` | Patient | Create booking (At-clinic or Payme/Click hold) | 
| `GET /api/v1/appointments/my` | Patient | Upcoming & past bookings | 
| `PATCH /api/v1/appointments/:id/reschedule` | Patient | Atomic move to new slot (allowed if >4h before visit) | 
| `POST /api/v1/appointments/:id/cancel` | Patient | Cancel booking; trigger refund if paid & >4h before visit; trigger waitlist ping | 
| `POST /api/v1/waitlist` | Patient | Subscribe to slot opening alert for a doctor + date | 
| `GET /api/v1/labs/my` | Patient | List lab results; `GET /api/v1/labs/:id/download` returns 60s presigned S3 URL | 
| `POST /api/v1/triage/recommend` | Public | Maps Uzbek/Russian symptoms to specialtySlug + live available doctors (non-diagnostic) | 
| `GET /api/v1/corporate/wallet` | Patient | Checks if patient's phone has an active B2B Corporate Health Wallet balance | 
| `POST /api/v1/reviews` | Patient | Create review (only allowed if `Appointment.status === 'COMPLETED'`) | 
| `POST /api/v1/clinic/slots/block` | Clinic Staff | Block time range on doctor calendar | 
| `PATCH /api/v1/clinic/appointments/:id/status` | Clinic Staff | Transition to `CHECKED_IN`, `COMPLETED`, `NO_SHOW`, or `CANCELLED_BY_CLINIC` | 
| `POST /api/v1/clinic/labs/upload` | Clinic Staff | Multipart PDF upload -> S3/R2 -> create `LabResult` -> push to patient Telegram | 

## 6. Telegram Bot & Interactive Flows (`apps/api/src/modules/telegram`)

* **`/start`:** Greets user in Uzbek/Russian, sends an inline button `web_app: { url: PATIENT_MINI_APP_URL }` ("Shifokor topish / Найти врача").

* **Booking Confirmation Push:** Sends card with Booking Code (`SB-48291`), Doctor, Clinic Address, Yandex Maps link, and inline `[Bekor qilish / Отменить]` button.

* **24h & 2h Interactive Reminders (Doctolib Pattern):** Sends message with 3 inline callback buttons:

  * `[Tasdiqlayman]` -> updates reminder status

  * `[Vaqtni ko'chirish]` -> opens Mini App directly to `/bookings?reschedule=ID`

  * `[Bekor qilish]` -> cancels appointment & frees slot immediately

* **Waitlist Alert:** When an appointment is cancelled, query matching `WaitlistEntry` rows and send an instant Telegram alert with a 1-tap booking deep link.

* **Clinic Staff Telegram Bot (`/staff`):** Authenticated receptionists can view `/today` queue, tap `[Keldi / Пришел]` to check in patients, tap `[Vaqtni yopish]` to block a slot in 5 seconds, or forward a lab PDF with the patient's phone number to publish directly to their Vault. Also automatically sends an **08:00 AM daily schedule summary** to each clinic's staff chat as an offline-resilient backup (anti-Doctolib outage guardrail).

* **6-Month Preventive Recall Push:** When an appointment is marked `COMPLETED` for a service with `recallMonths` set, BullMQ schedules a recall message with a 1-tap rebooking link.

* **Lab Result Push:** When a clinic uploads a PDF, send the PDF document directly via `bot.api.sendDocument()` with caption showing Clinic Name and Test Title.

## 7. Sequential Task Breakdown for Coding AI

Execute these tasks **in exact order**. Verify each phase compiles and passes tests before starting the next.

### Phase 0: AI Self-Bootstrap (Skills, Rules & MCP Config)

* **Task 0.1:** Create `CLAUDE.md`, `.cursor/rules/*.mdc`, and `.claude/skills/*.md` encoding all 7 domain skills from Section 0.1 (`uz-payments`, `telegram-miniapp`, `slot-concurrency`, `bilingual-ui`, `healthtech-security`, `seo-schema`, `analytics-funnel`).

* **Task 0.2:** Generate `.cursor/mcp.json` and `.mcp.json` templates for Context7, PostgreSQL, Redis, Playwright, shadcn/ui, and Sentry.

### Phase 1: Workspace, Docker & Database Foundation

* **Task 1.1:** Initialize `pnpm` monorepo with `turbo.json`, TypeScript strict config, ESLint, and `.env.example` containing all required variables (`DATABASE_URL`, `REDIS_URL`, `BOT_TOKEN`, `JWT_SECRET`, `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, `PAYME_MERCHANT_ID`, `PAYME_SECRET_KEY`, `CLICK_SERVICE_ID`, `CLICK_SECRET_KEY`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`).

* **Task 1.2:** Create `docker-compose.yml` for `postgres:16-alpine`, `redis:7-alpine`, and `minio/minio` (S3-compatible local storage).

* **Task 1.3:** Implement `packages/shared` with Tashkent districts (12 districts), Tashkent metro stations, medical specialties (`uz`/`ru`/`en`), UZS formatting helpers, and Zod validation schemas.

* **Task 1.4:** Write `apps/api/prisma/schema.prisma`, run initial migration, add the `uniq_active_doctor_slot` partial unique SQL index, and write `prisma/seed.ts` with 5 Tashkent clinics, 15 doctors across Dentistry/Cardiology/Diagnostics/Pediatrics, schedule rules, and sample services.

### Phase 2: Backend Core & Auth

* **Task 2.1:** Scaffold NestJS app in `apps/api` with global Zod validation pipe, exception filter, Swagger/OpenAPI docs (`/docs`), and `Asia/Tashkent` date utilities.

* **Task 2.2:** Implement Auth module: Telegram `initData` HMAC validator, Eskiz.uz SMS OTP service (with console-log mock fallback when `NODE_ENV=development`), JWT guard, and Role guard.

* **Task 2.3:** Implement `DoctorsModule` with search endpoint (`GET /doctors/search`) that computes the next 6 available live slots per doctor efficiently in batch, and `GET /doctors/:id/slots`.

### Phase 3: Booking Engine, Payments & Jobs

* **Task 3.1:** Implement `AppointmentsModule` with Redis distributed locking (`ioredis`), atomic DB creation, reschedule, cancel, and `WaitlistEntry` triggers.

* **Task 3.2:** Implement `PaymentsModule` with Payme JSON-RPC 2.0 (`CheckPerformTransaction`, `CreateTransaction`, `PerformTransaction`, `CancelTransaction`, `CheckTransaction`) and Click (`prepare`, `complete`) handlers with signature verification and idempotency.

* **Task 3.3:** Implement BullMQ workers (`slot_lock_expiry`, `appointment_reminders_24h`, `appointment_reminders_2h`, `waitlist_notifications`) and `TelegramModule` using `grammy` with interactive inline callbacks.

* **Task 3.4:** Implement `LabsModule` (S3/MinIO upload, 60s presigned download URL, Telegram PDF delivery) and `ReviewsModule` (strictly gated by `COMPLETED` appointments, updating `Doctor.ratingAvg` transactionally).

### Phase 4: Patient Web & Telegram Mini App (`apps/patient-web`)

* **Task 4.1:** Scaffold Next.js 15 app with Tailwind v4, `shadcn/ui`, `next-intl` (`uz`, `ru`, `en` JSON dictionaries), Dark/Light theme provider synced with Telegram `colorScheme`, and `@telegram-apps/sdk-react` wrapper.

* **Task 4.2:** Build Home (`/`) and Search Results (`/search`) pages with district/metro filters, fixed UZS price badges, and **inline clickable time-slot pills** on each doctor card.

* **Task 4.3:** Build Doctor Profile (`/doctors/[id]`), 3-Tap Booking Checkout (`/book`) with 10-minute payment hold countdown, and My Bookings (`/bookings`) with 1-tap Cancel/Reschedule.

* **Task 4.4:** Build Lab Results Vault (`/labs`) with inline PDF viewer + Telegram push trigger, and Profile (`/profile`) with saved family members.

* **Task 4.5 (Cherry on Top):** Add `Schema.org` JSON-LD (`MedicalClinic`, `Physician`) + dynamic `uz`/`ru` SEO meta tags on `/doctors/[id]` and `/search`, plus PostHog funnel event tracking (`search_executed` -> `slot_tapped` -> `booking_confirmed`).

### Phase 5: Clinic Admin Portal (`apps/clinic-portal`)

* **Task 5.1:** Scaffold Next.js 15 Clinic Portal with RBAC login, Today's Queue (`/dashboard`) with 1-click `CHECKED_IN` / `COMPLETED` / `NO_SHOW` actions.

* **Task 5.2:** Build Interactive Schedule Calendar (`/calendar`) with **Appointments vs. Availability** toggle and click-to-block time ranges.

* **Task 5.3:** Build Doctors & Pricing Manager (`/doctors` — enforcing non-zero fixed UZS prices), Lab PDF Uploader (`/labs`), and Analytics/Commission view (`/analytics`).

### Phase 6: Testing & Verification

* **Task 6.1:** Write Jest integration tests in `apps/api` covering:

  1. Concurrent booking race condition (10 parallel requests for the same slot -> exactly 1 succeeds, 9 return `409 Conflict`).

  2. Payme & Click signature verification + `PerformTransaction` confirming `PENDING_PAYMENT` appointment.

  3. 10-minute unpaid hold expiration releasing the slot and triggering waitlist notification.

* **Task 6.2:** Add `README.md` with exact local startup commands (`docker compose up -d`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev`).

### Phase 7: High-Profit Growth & Automation Upgrades

* **Task 7.1 (AI Symptom Triage):** Implement `POST /api/v1/triage/recommend` using an LLM with strict JSON output mapping Uzbek/Russian symptoms to `specialtySlug` + non-diagnostic disclaimer, and wire the home-screen triage bar in `apps/patient-web`.

* **Task 7.2 (Receptionist Staff Bot & 6-Month Recalls):** Add `/staff` commands to `TelegramModule` (today's queue, quick slot block, PDF-forward lab upload) and the `patient_recall_notifications` BullMQ job triggered on `COMPLETED` visits.

* **Task 7.3 (BNPL, Home-Visit Lab & B2B Wallets):** Add `UZUM_NASIYA` / `ALIF_NASIYA` installment checkout UI for >= 1,000,000 UZS services, `HOME_VISIT` address/fee toggle on lab bookings, and `CorporateAccount` / `EmployeeWallet` deduction at checkout.

---

## 8. Production Risk Mitigation & 95%+ Reliability Guarantees

Every high-risk failure mode (medical liability, double-booking, lost payments, wrong-patient lab leaks, and SMS/server outages) is eliminated by these mandatory engineering controls:

| Risk Area | Failure Mode | Mandatory 95%+ Safe Control |
| :--- | :--- | :--- |
| **Medical Liability (AI Triage)** | AI misroutes an emergency (e.g., chest pain, stroke, severe bleeding) to a routine slot next week. | **Deterministic Red-Flag Gate:** Before calling the LLM, scan input for emergency keywords (`uz`/`ru`/`en`). If matched, immediately display **"103 Tez yordamga qo'ng'iroq qiling"** and block routine booking. LLM only outputs `specialtySlug`—never diagnoses or prescribes. |
| **Double-Booking (Redis/DB)** | Redis restarts or two users tap the exact same slot simultaneously. | **DB-First Truth:** Redis `lock:slot` is a fast pre-filter; PostgreSQL `uniq_active_doctor_slot` partial unique index is the hard lock. Catch Postgres `23505` error and return `409 Conflict` with the next 3 closest open slots. |
| **Walk-In Conflict (Clinic)** | Clinic without MIS sync seats a walk-in patient in an online slot. | **Same-Day Buffer + Auto-Sync:** Enforce a minimum `now() + 30 min` buffer (`60 min` for non-API clinics) and push instant Telegram `[Tasdiqlash / Boshqa vaqt]` alerts to receptionists on every new booking. |
| **Late Payment Webhooks** | Payme/Click webhook arrives at minute 10:05 after `slot_lock_expiry` marked the booking `EXPIRED`. | **Late-Webhook Auto-Recovery:** If `PerformTransaction`/`complete` arrives on an `EXPIRED` booking and the slot is still free, re-confirm it atomically. If the slot was taken, **auto-trigger an immediate 100% refund** and send a 1-tap rebook link. |
| **Wrong-Patient Lab PDF** | Receptionist typos a phone number and sends a private MRI/blood PDF to a stranger. | **2-Factor Patient Match + PDF Sanitization:** Require matching **Phone + Booking Code (or Full Name confirmation modal)** before publishing. Validate `%PDF-` magic bytes, cap at 15MB, encrypt at rest (SSE), and serve via 60s presigned URLs. |
| **SMS & Bot Outages** | Eskiz.uz 30-day auth token expires or Telegram rate-limits broadcasts. | **Auto-Refresh & Rate Limiter:** Proactively refresh Eskiz.uz token every 20 days with automatic fallback to PlayMobile on 5xx errors; throttle BullMQ Telegram sends to `<= 25 msg/sec` with 5x exponential retry + dead-letter alerts. |
| **Zero-Downtime Deploys** | API restart drops an active booking or payment callback. | **Health & Backups:** Expose `GET /api/v1/health` (Postgres + Redis + S3 check), enable NestJS `SIGTERM` graceful shutdown, run daily encrypted `pg_dump` backups, and pipe Sentry fatal alerts to Founder Telegram. |
