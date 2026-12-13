---
name: uz-payments-skill
description: Uzbekistan money and payment rules for ShifoBook — tiyin BigInt storage, Payme JSON-RPC 2.0, Click MD5 prepare/complete, idempotency, refunds, receipts, settlements. Use whenever touching checkout, prices, payment webhooks, cancellations, or commission.
---

# uz-payments-skill

## 1. Money model (absolute)

| Layer           | Representation                                  |
| --------------- | ----------------------------------------------- |
| PostgreSQL      | `BIGINT` (Prisma `BigInt`) — tiyin              |
| NestJS / domain | `bigint` — tiyin                                |
| API JSON        | **string** of tiyin digits, e.g. `"15000000"`   |
| UI              | `formatUzs()` → `150 000 so'm` / `150 000 сум`  |
| Payme           | tiyin (native)                                  |
| Click           | **UZS sum** (convert once in the Click adapter) |

- `1 UZS = 100 tiyin`. `150 000 UZS = 15 000 000 tiyin`.
- Never use `Number`, `parseFloat`, or decimal libraries for money. Never store UZS in the DB.
- Service prices are mandatory and > 0. The clinic portal must block saving `0`/empty prices.
- Shared helpers: `uzsToTiyin(uzs)`, `tiyinToUzs(tiyin)`, `formatUzs(tiyin, locale)`,
  `formatTiyinAsUzsInput()`. All in `@shifobook/shared`.
- Serialize `BigInt` centrally (Nest interceptor / explicit DTO mapper), never rely on
  `JSON.stringify(bigint)` (it throws).

## 2. Payme Merchant API (JSON-RPC 2.0)

Endpoint: `POST /api/v1/webhooks/payme` (public route, no JWT; authenticate by Basic header).

```ts
// Credentials: base64("Paycom:" + PAYME_SECRET_KEY)
const expected =
  'Basic ' + Buffer.from(`Paycom:${process.env.PAYME_SECRET_KEY}`).toString('base64');
// constant-time compare, reject with JSON-RPC -32504
```

Request envelope:

```json
{ "jsonrpc": "2.0", "id": 42, "method": "CreateTransaction", "params": { "...": "..." } }
```

Response must always be JSON-RPC: `{ jsonrpc: "2.0", id, result }` or `{ jsonrpc: "2.0", id, error: { code, message } }`.
Never throw an HTML error page at Payme.

### 2.1 Methods

| Method                    | Behaviour                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CheckPerformTransaction` | Find appointment by `params.account.order_id` (booking id or `SB-…` code). Must be `PENDING_PAYMENT` (or re-confirmable `EXPIRED`), amount equals `priceTiyin`, service active. Return `{ allow: true }`.                                                                                                                                                           |
| `CreateTransaction`       | Idempotent on Payme `params.id`. Upsert `PaymentTransaction` keyed by `externalTxId`. Store `amountTiyin`, `rawPayload`, `provider = PAYME`, state 1. Return `{ create_time, transaction, state: 1 }`.                                                                                                                                                              |
| `PerformTransaction`      | Idempotent: if already performed (state 2) return stored timestamps. In one DB transaction set `PaymentTransaction.status = PAID`, `performedAt`, `Appointment.status = CONFIRMED`, `paymentStatus = PAID`, clear/keep `holdExpiresAt`; enqueue 24 h + 2 h reminders; push Telegram confirmation + receipt event. Return `{ perform_time, transaction, state: 2 }`. |
| `CancelTransaction`       | Idempotent. If not performed → state `-1` and appointment `CANCELLED_BY_PATIENT`/`EXPIRED` as appropriate. If performed → state `-2`, `PaymentStatus.REFUNDED`, `cancelledAt`; release slot, trigger waitlist. Return `{ cancel_time, transaction, state }`.                                                                                                        |
| `CheckTransaction`        | Return `{ create_time, perform_time, cancel_time, transaction, state, reason }` from stored row. Unknown tx → error `-31003`.                                                                                                                                                                                                                                       |

Amount validation must compare **integers in tiyin**. Reject with an appropriate JSON-RPC error
(e.g. `-31001` order not found, `-31008` cannot perform). Keep the mapping table in one place.

### 2.2 Idempotency & race rules

- `PaymentTransaction.externalTxId` is `@unique`. Use upsert/serializable transaction; a duplicate
  `CreateTransaction` returns the existing row, never a second charge.
- Replaying `PerformTransaction` twice must produce one confirmation and one receipt.
- Late webhook: if the appointment is `EXPIRED` but the slot is still free, atomically re-confirm and
  enqueue reminders. If the slot is taken, refund 100 % immediately and send a 1-tap rebook link.
- All webhook transitions happen inside a DB transaction. DB is the source of truth; Redis never owns
  payment state.

## 3. Click Shop API

Endpoint: `POST /api/v1/webhooks/click` (form-encoded or query params).

Signature:

```ts
import { createHash } from 'node:crypto';
// prepare: action = 0, complete: action = 1
const signString =
  `${click_trans_id}${service_id}${CLICK_SECRET_KEY}${merchant_trans_id}` +
  `${amount}${action}${sign_time}`;
const expected = createHash('md5').update(signString).digest('hex');
```

- Compare in constant time; reject with Click error `-1`.
- `amount` is **UZS**, not tiyin. Convert with `uzsToTiyin` exactly once when comparing to
  `appointment.priceTiyin`.
- `prepare` (`action=0`): validate service/merchant, appointment `PENDING_PAYMENT`, amount; return
  `{ error: 0, error_note: "Success" }`.
- `complete` (`action=1`): verify again; on `error=0` confirm + mark paid + receipt event. Return
  `{ error: 0, error_note: "Success", click_trans_id, merchant_trans_id, merchant_prepare_id, ... }`.
- Idempotent by `click_trans_id`; duplicate `complete` returns success without double-confirmation.
- Click refunds are **full-amount only** (and only within its supported window). Never implement a
  partial refund through Click. Bundle all add-ons (home-visit nurse fee, etc.) into the single
  `priceTiyin` of the appointment so a cancellation is always all-or-nothing.

## 4. Receipts, refunds & commission

- On `PerformTransaction` / Click `complete`: write receipt state and emit an SSE/WebSocket event so
  `/bookings` updates in under a second. No delayed “payment history” job.
- Cancellation policy: free full refund when cancellation happens **> 4 h** before `slotStartAt`.
  Clinic-fault cancellation of a paid booking → automatic 100 % refund + Telegram rebook link.
- `commissionCharged` flips to true only when status reaches `CHECKED_IN`/`COMPLETED` and
  `acquisitionSource = MARKETPLACE`. `CLINIC_DIRECT` is 0 % commission. `NO_SHOW` is never charged.
  `commissionBps` defaults to 1000 (10 %).
- BNPL (`UZUM_NASIYA`, `ALIF_NASIYA`) is offered only for `priceTiyin >= BNPL_MIN_AMOUNT_TIYIN`
  (`1 000 000 UZS = 100 000 000 tiyin`). Corporate wallets deduct atomically from `EmployeeWallet`
  and must not double-spend under concurrency (row lock + balance check).

## 5. Testing checklist for any payment change

1. Signature valid / invalid / missing.
2. Duplicate `CreateTransaction` returns same transaction.
3. Duplicate `PerformTransaction` confirms once.
4. Amount mismatch (tiyin vs UZS confusion) is rejected.
5. Pay-online hold expires at 10 min → `EXPIRED`; late perform recovers or refunds.
6. Cancellation > 4 h refunds fully; < 4 h follows policy and UI copy.
7. Clinic-fault cancel auto-refunds and pings waitlist.
8. No float appears anywhere in the money path (`grep -R "parseFloat\\|Number(.*price"`).
