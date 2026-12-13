import type { Appointment, Doctor, DoctorService, User } from '@prisma/client';
import request from 'supertest';
import {
  authHeader,
  cleanupTestData,
  createTestApp,
  createUser,
  restoreDoctorRating,
  type TestContext,
} from './helpers';

const DAY_MS = 86_400_000;

describe('Reviews', () => {
  let ctx: TestContext;
  const patientIds: string[] = [];
  let patient: User;
  let doctor: Doctor & { services: DoctorService[] };
  let completed: Appointment;
  let upcoming: Appointment;

  beforeAll(async () => {
    ctx = await createTestApp();
    doctor = await ctx.prisma.doctor.findFirstOrThrow({
      where: { isActive: true },
      include: { services: true },
      orderBy: { id: 'desc' },
    });
    const service = doctor.services[0];
    if (!service) {
      throw new Error('Seed doctor has no service');
    }

    patient = await createUser(ctx.prisma, { fullName: 'Review Patient' });
    patientIds.push(patient.id);

    const base = Date.now() + 40 * DAY_MS;
    completed = await ctx.prisma.appointment.create({
      data: {
        bookingCode: `SB-${String(20000 + (Date.now() % 70000))}`,
        patientId: patient.id,
        patientName: patient.fullName,
        patientPhone: patient.phone,
        clinicId: doctor.clinicId,
        branchId: doctor.branchId,
        doctorId: doctor.id,
        serviceId: service.id,
        slotStartAt: new Date(base - 2 * DAY_MS),
        slotEndAt: new Date(base - 2 * DAY_MS + 30 * 60_000),
        priceTiyin: service.priceTiyin,
        status: 'COMPLETED',
        paymentProvider: 'AT_CLINIC',
        paymentStatus: 'PAID',
      },
    });
    upcoming = await ctx.prisma.appointment.create({
      data: {
        bookingCode: `SB-${String(30000 + (Date.now() % 60000))}`,
        patientId: patient.id,
        patientName: patient.fullName,
        patientPhone: patient.phone,
        clinicId: doctor.clinicId,
        branchId: doctor.branchId,
        doctorId: doctor.id,
        serviceId: service.id,
        slotStartAt: new Date(base),
        slotEndAt: new Date(base + 30 * 60_000),
        priceTiyin: service.priceTiyin,
        status: 'CONFIRMED',
        paymentProvider: 'AT_CLINIC',
        paymentStatus: 'UNPAID',
      },
    });
  });

  afterAll(async () => {
    await cleanupTestData(ctx.prisma, patientIds);
    await restoreDoctorRating(ctx.prisma, doctor.id);
    await ctx.app.close();
  });

  it('rejects a review before the visit is COMPLETED', async () => {
    const response = await request(ctx.server)
      .post('/api/v1/reviews')
      .set(authHeader(ctx.app, patient))
      .send({ appointmentId: upcoming.id, rating: 5 });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('REVIEW_NOT_ELIGIBLE');
  });

  it('accepts one verified review and updates the doctor aggregate', async () => {
    const response = await request(ctx.server)
      .post('/api/v1/reviews')
      .set(authHeader(ctx.app, patient))
      .send({ appointmentId: completed.id, rating: 4, comment: 'Good visit' });
    expect(response.status).toBe(201);
    expect(response.body.rating).toBe(4);
    expect(response.body.isVerified).toBe(true);

    const updated = await ctx.prisma.doctor.findUniqueOrThrow({ where: { id: doctor.id } });
    expect(updated.reviewCount).toBeGreaterThanOrEqual(1);
    expect(updated.ratingAvg).toBeGreaterThan(0);

    const list = await request(ctx.server).get(`/api/v1/doctors/${doctor.id}/reviews`);
    expect(list.status).toBe(200);
    expect(list.body.some((item: { id: string }) => item.id === response.body.id)).toBe(true);
  });

  it('rejects a second review for the same appointment', async () => {
    const response = await request(ctx.server)
      .post('/api/v1/reviews')
      .set(authHeader(ctx.app, patient))
      .send({ appointmentId: completed.id, rating: 5 });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('REVIEW_ALREADY_EXISTS');
  });
});
