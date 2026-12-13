import type { User } from '@prisma/client';
import request from 'supertest';
import { AppointmentsService } from '../src/modules/appointments/appointments.service';
import {
  appointmentBody,
  authHeader,
  bookAppointment,
  cleanupTestData,
  createTestApp,
  createUser,
  pickBookableSlot,
  type TestContext,
} from './helpers';

describe('Appointments concurrency & holds', () => {
  let ctx: TestContext;
  const patientIds: string[] = [];

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await cleanupTestData(ctx.prisma, patientIds);
    await ctx.app.close();
  });

  async function makePatient(): Promise<User> {
    const user = await createUser(ctx.prisma);
    patientIds.push(user.id);
    return user;
  }

  it('lets exactly one of 10 concurrent requests win the same slot', async () => {
    const patient = await makePatient();
    const slot = await pickBookableSlot(ctx.app, ctx.prisma, 0);
    const body = appointmentBody(slot, {
      patientPhone: patient.phone,
      patientName: patient.fullName,
    });

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(ctx.server)
          .post('/api/v1/appointments')
          .set(authHeader(ctx.app, patient))
          .send(body),
      ),
    );

    const successful = responses.filter((response) => response.status === 201);
    const conflicts = responses.filter((response) => response.status === 409);
    expect(successful).toHaveLength(1);
    expect(conflicts).toHaveLength(9);

    for (const conflict of conflicts) {
      expect(['SLOT_TAKEN', 'SLOT_LOCKED', 'SLOT_UNAVAILABLE']).toContain(
        conflict.body?.error?.code,
      );
    }

    const rows = await ctx.prisma.appointment.findMany({
      where: { doctorId: slot.doctorId, slotStartAt: new Date(slot.slotStartAt) },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe('CONFIRMED');
  });

  it('expires a stale PENDING_PAYMENT hold before inserting, so the slot is reusable', async () => {
    const firstPatient = await makePatient();
    const secondPatient = await makePatient();
    const slot = await pickBookableSlot(ctx.app, ctx.prisma, 1);

    const online = await bookAppointment(ctx, firstPatient, {
      ...appointmentBody(slot, { patientPhone: firstPatient.phone }),
      paymentProvider: 'PAYME',
    });
    expect(online.status).toBe(201);
    expect(online.body.appointment.status).toBe('PENDING_PAYMENT');
    expect(online.body.checkout.provider).toBe('PAYME');

    await ctx.prisma.appointment.update({
      where: { id: online.body.appointment.id },
      data: { holdExpiresAt: new Date(Date.now() - 60_000) },
    });

    const second = await bookAppointment(ctx, secondPatient, {
      ...appointmentBody(slot, { patientPhone: secondPatient.phone }),
      paymentProvider: 'AT_CLINIC',
    });
    expect(second.status).toBe(201);
    expect(second.body.appointment.status).toBe('CONFIRMED');

    const stale = await ctx.prisma.appointment.findUnique({
      where: { id: online.body.appointment.id },
    });
    expect(stale?.status).toBe('EXPIRED');
  });

  it('reschedules atomically and leaves the old booking untouched on conflict', async () => {
    const patient = await makePatient();
    const other = await makePatient();
    const first = await pickBookableSlot(ctx.app, ctx.prisma, 2);

    const created = await bookAppointment(
      ctx,
      patient,
      appointmentBody(first, {
        patientPhone: patient.phone,
      }),
    );
    expect(created.status).toBe(201);

    const second = await pickBookableSlot(ctx.app, ctx.prisma, 2);
    const moved = await request(ctx.server)
      .patch(`/api/v1/appointments/${created.body.appointment.id}/reschedule`)
      .set(authHeader(ctx.app, patient))
      .send({ slotStartAt: second.slotStartAt });
    expect(moved.status).toBe(200);
    expect(moved.body.appointment.slotStartAt).toBe(second.slotStartAt);

    const third = await pickBookableSlot(ctx.app, ctx.prisma, 2);
    const blocked = await bookAppointment(
      ctx,
      other,
      appointmentBody(third, {
        patientPhone: other.phone,
      }),
    );
    expect(blocked.status).toBe(201);

    const conflict = await request(ctx.server)
      .patch(`/api/v1/appointments/${created.body.appointment.id}/reschedule`)
      .set(authHeader(ctx.app, patient))
      .send({ slotStartAt: third.slotStartAt });
    expect(conflict.status).toBe(409);

    const unchanged = await ctx.prisma.appointment.findUnique({
      where: { id: created.body.appointment.id },
    });
    expect(unchanged?.slotStartAt.toISOString()).toBe(second.slotStartAt);
  });

  it('cancels a booking, frees the slot and registers a waitlist entry', async () => {
    const patient = await makePatient();
    const slot = await pickBookableSlot(ctx.app, ctx.prisma, 3);
    const created = await bookAppointment(
      ctx,
      patient,
      appointmentBody(slot, {
        patientPhone: patient.phone,
      }),
    );
    expect(created.status).toBe(201);

    const date = created.body.appointment.displayDate;
    const waitlist = await request(ctx.server)
      .post('/api/v1/waitlist')
      .set(authHeader(ctx.app, patient))
      .send({ doctorId: slot.doctorId, targetDate: date });
    expect(waitlist.status).toBe(201);

    const cancelled = await request(ctx.server)
      .post(`/api/v1/appointments/${created.body.appointment.id}/cancel`)
      .set(authHeader(ctx.app, patient))
      .send({ reason: 'Schedule conflict' });
    expect(cancelled.status).toBe(201);
    expect(cancelled.body.appointment.status).toBe('CANCELLED_BY_PATIENT');
    expect(cancelled.body.refunded).toBe(false);

    const slots = await request(ctx.server)
      .get(`/api/v1/doctors/${slot.doctorId}/slots`)
      .query({ date });
    expect(slots.status).toBe(200);
    expect(
      slots.body.slots.some((item: { startAt: string }) => item.startAt === slot.slotStartAt),
    ).toBe(true);
  });

  it('expires hold workers release the slot for waitlisted patients', async () => {
    const patient = await makePatient();
    const slot = await pickBookableSlot(ctx.app, ctx.prisma, 4);
    const created = await bookAppointment(ctx, patient, {
      ...appointmentBody(slot, { patientPhone: patient.phone }),
      paymentProvider: 'PAYME',
    });
    expect(created.status).toBe(201);

    await ctx.prisma.appointment.update({
      where: { id: created.body.appointment.id },
      data: { holdExpiresAt: new Date(Date.now() - 1_000) },
    });
    await ctx.prisma.waitlistEntry.create({
      data: {
        patientId: patient.id,
        doctorId: slot.doctorId,
        targetDate: new Date(created.body.appointment.slotStartAt),
      },
    });

    const expired = await ctx.app
      .get(AppointmentsService)
      .expirePendingHold(created.body.appointment.id);
    expect(expired).toBe(true);

    const stored = await ctx.prisma.appointment.findUniqueOrThrow({
      where: { id: created.body.appointment.id },
    });
    expect(stored.status).toBe('EXPIRED');

    const slots = await request(ctx.server)
      .get(`/api/v1/doctors/${slot.doctorId}/slots`)
      .query({ date: created.body.appointment.displayDate });
    expect(slots.status).toBe(200);
    expect(
      slots.body.slots.some((item: { startAt: string }) => item.startAt === slot.slotStartAt),
    ).toBe(true);
  });

  it('rejects unauthenticated booking', async () => {
    const slot = await pickBookableSlot(ctx.app, ctx.prisma, 4);
    const response = await request(ctx.server)
      .post('/api/v1/appointments')
      .send(appointmentBody(slot));
    expect(response.status).toBe(401);
  });
});
