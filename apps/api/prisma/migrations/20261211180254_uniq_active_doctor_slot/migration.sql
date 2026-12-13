-- Hard database guardrail against double-booking.
-- Redis `lock:slot:{doctorId}:{slotStartAt}` is only a fast pre-filter; this partial
-- unique index is the authoritative lock. Application code must catch PostgreSQL
-- error 23505 and return HTTP 409 with the next three available slots.
CREATE UNIQUE INDEX "uniq_active_doctor_slot"
ON "Appointment" ("doctorId", "slotStartAt")
WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED');
