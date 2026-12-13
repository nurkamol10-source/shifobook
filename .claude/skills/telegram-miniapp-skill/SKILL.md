---
name: telegram-miniapp-skill
description: Telegram Mini App and bot rules for ShifoBook — initData HMAC-SHA256 verification, @telegram-apps/sdk-react MainButton/BackButton/Haptics, colorScheme sync, dev mock fallback, grammY bot flows, reminders, waitlist and lab pushes. Use for any Telegram-related code.
---

# telegram-miniapp-skill

## 1. initData verification (server-side, mandatory)

`Telegram.WebApp.initData` is a URL-encoded query string. Verify before trusting any field:

```ts
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 86_400,
): URLSearchParams {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) throw new Error('TELEGRAM_INIT_DATA_MISSING_HASH');
  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calculated = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const a = Buffer.from(calculated, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new Error('TELEGRAM_INIT_DATA_INVALID');
  }

  const authDate = Number(params.get('auth_date') ?? 0);
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSeconds) {
    throw new Error('TELEGRAM_INIT_DATA_EXPIRED');
  }
  return params;
}
```

- `user` is a JSON string inside the params — `JSON.parse` only after signature verification.
- Upsert `User` by `telegramId`; if `phone` is missing, request contact via
  `Telegram.WebApp.requestContact()` or fall back to Eskiz SMS OTP.
- Never trust `initDataUnsafe` for authorization, only for optimistic UI.
- In production, refuse the dev mock unconditionally (`NODE_ENV === 'production'` guard).

## 2. Client SDK usage (`@telegram-apps/sdk-react`)

- Wrap the app in `AppRoot` / SDK provider; initialize once with `init()`.
- Native chrome:
  - `MainButton`: label = primary action (`Band qilish` / `Записаться`), `showProgress()` during
    network calls, hide on unmount/route change.
  - `BackButton`: visible on nested screens, `onClick` navigates back; never duplicate a custom back
    chevron when inside Telegram.
  - `HapticFeedback`: `impactOccurred('light')` on slot tap, `notificationOccurred('success')` on
    confirmed booking, `'error'` on 409/conflict.
- Theme: read `themeParams`/`colorScheme`; when it changes, update the root `dark` class and the CSS
  token set in `globals.css`. Manual toggle must still work; Telegram sync wins on open.
- Use `expand()` for full height and safe-area insets for the sticky checkout CTA.
- Deep links: `/book?doctorId=…&serviceId=…&slotStartAt=…` must open Step 2 directly (slot pills).
- Never block the app if the SDK is absent: browser testing is a first-class path.

## 3. Development mock (browser-safe)

```ts
const isTelegram = typeof window !== 'undefined' && Boolean(window.Telegram?.WebApp?.initData);
const useMock = process.env.NODE_ENV === 'development' && !isTelegram;
// mock user: { id: 990000001, first_name: 'Demo', last_name: 'Patient', username: 'demo_patient' }
```

- Mock auth must call the real API with a `X-Dev-Telegram-Mock` header that the API accepts **only**
  when `NODE_ENV !== 'production'` and `TELEGRAM_DEV_MOCK_SECRET` matches.
- Do not persist the mock user as a real Telegram identity; mark it clearly in logs.

## 4. Bot flows (grammY)

- `/start`: detect `language_code` (uz/ru/en), greet, send inline `web_app` button to
  `TELEGRAM_MINI_APP_URL` (`Shifokor topish` / `Найти врача`).
- Booking confirmation card: booking code (`SB-48291`), doctor, clinic + address, Yandex Maps URL,
  price, and inline `[Bekor qilish / Отменить]`.
- 24 h and 2 h reminders with three inline buttons:
  `[Tasdiqlayman]`, `[Vaqtni ko'chirish]` (opens `/bookings?reschedule=ID` in the Mini App),
  `[Bekor qilish]` (cancels and frees the slot immediately).
- Waitlist: on cancellation/expiry, find matching `WaitlistEntry` rows and send a 1-tap booking link.
- Lab result: `sendDocument` with caption `Clinic — Test title`; file fetched from private storage,
  never a public URL. Optionally send an encrypted 60 s presigned link instead of the document.
- Staff bot: `/today` queue, `[Keldi / Пришел]` check-in, `[Vaqtni yopish]` quick block, forward PDF +
  phone + booking code to publish to the vault. 08:00 Asia/Tashkent daily schedule summary is always
  sent to staff chat as an outage-proof backup.
- Recall: when an appointment becomes `COMPLETED` and the service has `recallMonths`, schedule a
  BullMQ recall push with a rebooking deep link.

## 5. Delivery reliability

- Throttle all bot sends to **≤ 25 messages/second** (grammY `autoRetry` + a limiter).
- Retry 429/5xx with exponential backoff (5 attempts); after that, write to a dead-letter table and
  alert Sentry → founder Telegram.
- Do not send PHI in logs. Retry payloads store IDs, not lab contents.
- Callback handlers must be idempotent: double-tapping `[Bekor qilish]` returns the already-cancelled
  state, never a second refund.
- Webhook secret: validate `X-Telegram-Bot-Api-Secret-Token` against
  `TELEGRAM_WEBHOOK_SECRET`; use long polling only in development.

## 6. Mini App performance & UX

- First meaningful paint < 2 s on 3G; no blocking font fetches for the Mini App shell.
- Persist language choice per `telegramId` + local fallback; default to Telegram `language_code`,
  then `uz`.
- Buttons must be ≥ 44px; bottom CTA respects the Telegram viewport and safe area.
- All strings via next-intl keys; no hardcoded Uzbek/Russian text in TSX.
