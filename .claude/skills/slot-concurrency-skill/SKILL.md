---
name: slot-concurrency-skill
description: ShifoBook slot engine, double-booking prevention and timezone rules — UTC storage, Asia/Tashkent rendering (UTC+5), Redis slot locks, PostgreSQL uniq_active_doctor_slot, 10-minute holds, waitlist, same-day buffers. Use for availability, booking, reschedule, cancellation, and reminder work.
---

# slot-concurrency-skill

## 1. Timezone law

- Database: `timestamptz`, always UTC. Prisma `DateTime` stores an instant.
- Business day boundaries, schedule rules (`"09:00"`, `"17:00"`), slot labels, reminder times and
  analytics grouping use **`Asia/Tashkent` (UTC+5, no DST)**.
- Never use `Date#getHours()`, `setHours()`, `toLocaleString()` without an explicit `timeZone`, or
  server-local midnight. Use `@shifobook/shared` helpers:
  - `tashkentDateBoundsUtc('2026-05-14') → { start: 2026-05-13T19:00:00Z, end: 2026-05-14T19:00:00Z }`
  - `tashkentTimeToUtcIso(date, '14:30')`
  - `formatTashkentTime(date) → '14:30'`
  - `tashkentIsoWeekday(date) → 1…7`
  - `addMinutesUtc(date, n)`
- A Tashkent calendar date must be converted with the fixed `+05:00` offset; do not infer the offset
  from the server.

## 2. Slot generation algorithm (`GET /api/v1/doctors/:id/slots?date=YYYY-MM-DD`)

1. Validate `date` (`z.coerce.date()` + `YYYY-MM-DD` regex). Compute UTC day bounds for Tashkent.
2. Load the doctor's `DoctorScheduleRule` for `dayOfWeek` (1 = Monday … 7 = Sunday).
   Missing/inactive → `[]`.
3. Generate candidates from `startTime` to `endTime`, step `slotDurationMin`.
   - Skip any candidate that overlaps `[breakStart, breakEnd)`.
   - Skip if `slotStart < now() + BOOKING_MIN_NOTICE_MINUTES` (30 min default; 60 min for clinics
     flagged non-API).
4. Load `BlockedSlot` rows overlapping the day; subtract overlapping intervals.
5. Load appointments with status in `['PENDING_PAYMENT','CONFIRMED','CHECKED_IN','COMPLETED']` for
   the day; subtract their intervals. A `PENDING_PAYMENT` whose `holdExpiresAt < now()` is **not**
   blocking.
6. Return `{ startAt: ISO-UTC, endAt: ISO-UTC, displayTime: '14:30', available: true }[]`.
7. Cache the rendered slot list per `doctorId + date` for ~15 s in Redis if needed; invalidate on
   booking, cancel, reschedule and block. Never cache the authoritative availability check used
   inside the booking transaction.

## 3. Booking concurrency (defence in depth)

```ts
const key = `lock:slot:${doctorId}:${slotStartAt.toISOString()}`;
const token = randomUUID();
const locked = await redis.set(key, token, 'PX', 10_000, 'NX');
if (!locked) throw new ConflictException('SLOT_LOCKED');
try {
  await prisma.$transaction(async (tx) => {
    // authoritative re-check, then create
    const clash = await tx.appointment.findFirst({
      where: {
        doctorId,
        slotStartAt,
        OR: [
          { status: { in: ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] } },
          { status: 'PENDING_PAYMENT', holdExpiresAt: { gt: new Date() } },
        ],
      },
      select: { id: true },
    });
    if (clash) throw new ConflictException('SLOT_TAKEN');
    await tx.appointment.create({ data: { ... } });
  });
} catch (e) {
  if (isPrismaUniqueViolation(e, '23505')) {
    throw new ConflictException({ code: 'SLOT_TAKEN', alternatives: await nextThreeSlots(...) });
  }
  throw e;
} finally {
  // Lua compare-and-delete so we never release somebody else's lock
  await redis.eval(
    `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`,
    1,
    key,
    token,
  );
}
```

Hard guarantee is the partial unique index (migration `add_uniq_active_doctor_slot`):

```sql
CREATE UNIQUE INDEX uniq_active_doctor_slot
ON "Appointment" ("doctorId", "slotStartAt")
WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED');
```

- Redis is a fast pre-filter only. It can restart; never treat it as truth.
- On Postgres `23505` return **409** with `{ code: 'SLOT_TAKEN', alternatives: [next 3 slots] }`.
- The same lock + re-check pattern applies to **reschedule**: lock the NEW slot, atomically move the
  appointment, and the old slot becomes free. A reschedule is allowed only when `> 4 h` before the
  current `slotStartAt`.
- Cancellation: update status, then notify `WaitlistEntry` rows for that doctor/date. Frees the slot
  immediately because the partial index no longer matches.

## 4. Payment holds & expiry

- Online payment returns an appointment in `PENDING_PAYMENT` with `holdExpiresAt = now + 10 min`.
- Enqueue BullMQ `slot_lock_expiry` with `delay: 600_000`, `jobId: appointmentId` (idempotent).
- Worker: if still `PENDING_PAYMENT` and `holdExpiresAt <= now`, set `EXPIRED`, then query waitlist
  (`doctorId`, `targetDate` same Tashkent day, `notified = false`), send Telegram alerts, set notified.
- At-clinic bookings are `CONFIRMED` immediately (OTP-verified) and enqueue 24 h / 2 h reminders.
- Late payment recovery: on `PerformTransaction`/Click `complete` for an `EXPIRED` appointment:
  - Slot still free → re-confirm atomically and send the confirmation.
  - Slot taken → automatic 100 % refund + 1-tap rebook link.

## 5. Reminders & recall

- Reminder jobs store `appointmentId`; the worker re-reads status and skips if not `CONFIRMED` (or
  `CHECKED_IN`). 24 h and 2 h before `slotStartAt`, converted to UTC.
- Interactive Telegram buttons must be idempotent and verify that the appointment still belongs to
  the Telegram user.
- Recall jobs: on `COMPLETED`, if `DoctorService.recallMonths != null`, schedule a message at
  `slotStartAt + recallMonths` (Tashkent 10:00) with a rebook deep link.

## 6. Testing (Phase 6 contract)

1. 10 parallel `POST /appointments` for the exact same slot → exactly 1 success, 9 × `409`.
2. A `PENDING_PAYMENT` expired at 10:00:01 must not block the slot at 10:00:02.
3. Cancelling must free the slot and notify the waitlist within one worker tick.
4. DST is a non-issue in Uzbekistan, but tests must still assert UTC storage and `+05:00` display.
5. Reschedule to a taken slot returns 409 and leaves the original booking untouched.
