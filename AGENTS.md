# AGENTS.md — ShifoBook agent entrypoint

`CLAUDE.md` is the canonical operating manual for this repository. Read it before changing code,
then load the matching skill from `.claude/skills/<skill-name>/SKILL.md` (mirrored as
`.cursor/rules/<skill-name>.mdc`) for the domain you are touching.

Non-negotiable quick reference (full detail in `CLAUDE.md` §1):

- **Money:** integer tiyin as `bigint` / Prisma `BigInt`; JSON money is a decimal string.
  1 UZS = 100 tiyin. Never floats.
- **Time:** store `timestamptz` UTC; generate/display slots in `Asia/Tashkent` (UTC+5).
- **Slots:** Redis `lock:slot:{doctorId}:{slotStartAt}` is a pre-filter; PostgreSQL partial unique
  index `uniq_active_doctor_slot` is the hard guardrail. Never remove it.
- **IDs:** non-sequential `cuid()`; every patient-owned read/write re-checks ownership (no BOLA).
- **Privacy:** lab PDFs are private, 60s presigned URLs, validated `%PDF-` magic bytes; no PHI in
  analytics/logs; no third-party ad pixels on `/book`, `/bookings`, `/labs`.
- **i18n:** Uzbek (Latin), Russian, English dictionaries; zero hardcoded UI strings.
- **Payments:** Payme JSON-RPC and Click handlers are idempotent and signature-verified.
- **Phase discipline:** work strictly in the phase order in `docs/BLUEPRINT.md` §7. Phase 2 = NestJS core, Zod validation,
  Swagger `/docs`, Telegram `initData` + Eskiz OTP auth, JWT/role guards, doctors search + slots.

Definition of done: `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm format:check` all pass;
migrations are append-only; the API compiles with zero TypeScript errors.
