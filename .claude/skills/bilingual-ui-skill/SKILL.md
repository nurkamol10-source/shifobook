---
name: bilingual-ui-skill
description: ShifoBook localization and design-system rules — next-intl uz/ru/en with zero hardcoded strings, tiyin/UZS formatting, tabular numerals, light/dark parity, Telegram colorScheme sync, 44px touch targets. Use for every patient or clinic UI change.
---

# bilingual-ui-skill

## 1. Languages and strings

- Supported locales: **`uz` (Uzbek Latin, default), `ru` (Russian), `en` (English)**.
- Zero hardcoded user-visible strings in components. Everything goes through `next-intl`:
  `useTranslations('Booking')`, `getTranslations(...)` on the server.
- Message files: `apps/patient-web/messages/{uz,ru,en}.json`,
  `apps/clinic-portal/messages/{uz,ru,en}.json`. Keys are grouped by domain
  (`Common`, `Home`, `Search`, `Doctor`, `Booking`, `Bookings`, `Labs`, `Profile`, `Errors`).
- Key parity is enforced: all three files must have the same leaf keys. Add a CI check/test.
- Uzbek Latin must use the correct apostrophes: `o‘`/`o'`, `g‘`/`g'`, `‘`; never transliterate to
  Cyrillic in the `uz` locale. Russian is Cyrillic. English is Latin.
- Dates: `Intl.DateTimeFormat(locale, { timeZone: 'Asia/Tashkent' })`; Uzbek months
  (`yanvar`, `fevral`, …), Russian genitive forms. Use shared helpers, not ad-hoc formatting.
- Phone numbers display as `+998 90 123 45 67`; input masks accept `+998`, `998`, `8`, or `0`
  prefixes but normalize to E.164 before API calls.
- Errors are localized by code: API returns `{ code: 'SLOT_TAKEN' }`; UI maps it to a translated
  message. Never display raw server English.

## 2. Money & numerals

- Always call `formatUzs(tiyinAmount, locale)` from `@shifobook/shared`.
  - `uz`: `150 000 so'm`
  - `ru`: `150 000 сум`
  - `en`: `150 000 UZS`
- Never divide by 100 inline, never use `toLocaleString` on tiyin directly.
- Apply `font-variant-numeric: tabular-nums` (Tailwind `tabular-nums`) to every price, time slot,
  countdown timer (`09:59`), phone, booking code, and table numeric column.
- Prices in cards must be fixed and visible — no “price on request”, no hidden commission.

## 3. Design tokens & dark mode

Use CSS variables from the blueprint; never hex codes in components.

```css
:root {
  --bg-canvas: #f8fafc;
  --bg-surface: #ffffff;
  --bg-subtle: #f1f5f9;
  --text-primary: #0f172a;
  --text-secondary: #475569;
  --brand-primary: #0d9488;
  --brand-hover: #0f766e;
  --status-success: #16a34a;
  --status-warning: #d97706;
  --status-danger: #dc2626;
  --border-subtle: #e2e8f0;
}
.dark {
  --bg-canvas: #0b1120;
  --bg-surface: #111827;
  --bg-subtle: #1e293b;
  --text-primary: #f8fafc;
  --text-secondary: #94a3b8;
  --brand-primary: #14b8a6;
  --brand-hover: #2dd4bf;
  --status-success: #22c55e;
  --status-warning: #f59e0b;
  --status-danger: #ef4444;
  --border-subtle: #1f2937;
}
```

- Map tokens in Tailwind v4 `@theme` (e.g. `--color-canvas`, `--color-surface`).
- Dark mode is required from day one; use `class` strategy with a theme provider.
- Theme precedence: manual user choice (persisted) → `window.Telegram.WebApp.colorScheme` on open →
  `prefers-color-scheme`. Listen for `themeChanged` when inside Telegram.
- Never use pure black `#000` or pure white text on medical content; use the tokens.
- Status colors are semantic: pending hold = warning, confirmed/ready = success, cancelled = danger.
  Do not rely on color alone — pair with icon/text (accessibility).

## 4. Typography & layout

- `Plus Jakarta Sans` headings, `Inter` body, loaded with `next/font` (Latin + Cyrillic subsets).
- Minimum button/slot height **44px**; mobile-first layouts; sticky bottom CTA on checkout.
- Cards: `rounded-2xl`, subtle border, no heavy shadows; calm medical trust aesthetic.
- 2×4 category grid on home; horizontal “Earliest available today” carousel with snap scrolling.
- Loading states: skeletons matching final card dimensions; no layout shift.
- Focus rings visible in both themes; WCAG AA contrast (4.5:1 body, 3:1 large).

## 5. Telegram Mini App specifics

- Respect `safeAreaInset` / `contentSafeAreaInset` on iOS.
- Native `MainButton` only for the primary action; secondary actions in-page.
- `colorScheme` sync must update the `<html class="dark">` immediately without a flash.
- The same routes serve both SEO web and Mini App; do not fork components unnecessarily. Detect
  Telegram at the provider level, not inside every card.
- Do not use Telegram theme colors for medical status semantics; keep ShifoBook status tokens.

## 6. Copy & UX guardrails

- Booking flow: exactly 3 taps after slot selection (confirm → payment method → confirm).
- Cancellation copy must state the real policy: “4 soat oldin bepul bekor qilish”.
- Prices, addresses, working hours and phone numbers are always visible; no “leave your number and
  we will call you”.
- AI triage copy must include a non-diagnostic disclaimer and immediately show `103` for red flags.
- Paid ranking must be labeled `Reklama` / `Реклама` — never disguised.
- Every new screen ships with uz/ru/en strings, light/dark screenshots, and keyboard focus states.
