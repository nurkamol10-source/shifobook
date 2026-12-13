import type { Appointment, Clinic, Doctor, DoctorService, User } from '@prisma/client';
import request from 'supertest';
import {
  authHeader,
  cleanupTestData,
  createTestApp,
  createUser,
  type TestContext,
} from './helpers';
import { S3Service } from '../src/modules/storage/s3.service';

const PDF_BYTES = Buffer.from('%PDF-1.4\n% ShifoBook integration test\n%%EOF\n', 'utf8');
const DAY_MS = 86_400_000;

describe('Lab PDFs, 2-factor match and health', () => {
  let ctx: TestContext;
  const patientIds: string[] = [];
  const staffIds: string[] = [];
  let staff: User;
  let patient: User;
  let otherPatient: User;
  let appointment: Appointment & { doctor: Doctor; clinic: Clinic; service: DoctorService };

  beforeAll(async () => {
    ctx = await createTestApp();

    const doctor = await ctx.prisma.doctor.findFirstOrThrow({
      where: { isActive: true },
      include: { clinic: true, services: true },
      orderBy: { id: 'desc' },
    });
    const service = doctor.services[0];
    if (!service) {
      throw new Error('Seed doctor has no service');
    }

    patient = await createUser(ctx.prisma, { fullName: 'Lab Patient One' });
    otherPatient = await createUser(ctx.prisma, { fullName: 'Lab Patient Two' });
    patientIds.push(patient.id, otherPatient.id);
    staff = await createUser(ctx.prisma, {
      fullName: 'Clinic Receptionist',
      role: 'RECEPTIONIST',
      clinicId: doctor.clinicId,
    });
    staffIds.push(staff.id);

    const slotStartAt = new Date(Date.now() + 30 * DAY_MS + (Date.now() % 600_000));
    appointment = await ctx.prisma.appointment.create({
      data: {
        bookingCode: `SB-${String(10000 + (Date.now() % 80000))}`,
        patientId: patient.id,
        patientName: patient.fullName,
        patientPhone: patient.phone,
        clinicId: doctor.clinicId,
        branchId: doctor.branchId,
        doctorId: doctor.id,
        serviceId: service.id,
        slotStartAt,
        slotEndAt: new Date(slotStartAt.getTime() + 30 * 60_000),
        priceTiyin: service.priceTiyin,
        status: 'COMPLETED',
        paymentProvider: 'AT_CLINIC',
        paymentStatus: 'PAID',
      },
      include: { doctor: true, clinic: true, service: true },
    });
  });

  afterAll(async () => {
    const labs = await ctx.prisma.labResult.findMany({
      where: { patientId: { in: patientIds } },
      select: { s3Key: true },
    });
    const s3 = ctx.app.get(S3Service);
    await Promise.allSettled(labs.map((lab) => s3.deleteObject(lab.s3Key)));
    await cleanupTestData(ctx.prisma, patientIds, staffIds);
    await ctx.app.close();
  });

  function upload(
    meta: Record<string, string>,
    payload: Buffer = PDF_BYTES,
    contentType = 'application/pdf',
  ) {
    let builder = request(ctx.server)
      .post('/api/v1/clinic/labs/upload')
      .set(authHeader(ctx.app, staff));
    for (const [key, value] of Object.entries(meta)) {
      builder = builder.field(key, value);
    }
    return builder.attach('file', payload, { filename: 'lab.pdf', contentType });
  }

  it('reports Postgres, Redis and object storage in /health', async () => {
    const response = await request(ctx.server).get('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.checks).toEqual({ database: true, redis: true, storage: true });
  });

  it('accepts phone + booking code and serves a 60-second presigned PDF', async () => {
    const response = await upload({
      patientPhone: patient.phone,
      bookingCode: appointment.bookingCode,
      titleUz: 'Qon tahlili',
      titleRu: 'Анализ крови',
    });

    expect(response.status).toBe(201);
    expect(response.body.title).toEqual({ uz: 'Qon tahlili', ru: 'Анализ крови' });
    expect(response.body.clinicName.uz.length).toBeGreaterThan(0);
    expect(response.body).not.toHaveProperty('s3Key');

    const labId = response.body.id as string;
    const download = await request(ctx.server)
      .get(`/api/v1/labs/${labId}/download`)
      .set(authHeader(ctx.app, patient));
    expect(download.status).toBe(200);
    expect(download.body.expiresInSeconds).toBe(60);
    const url = new URL(download.body.url);
    expect(url.searchParams.has('X-Amz-Signature')).toBe(true);

    const fetched = await fetch(download.body.url);
    expect(fetched.status).toBe(200);
    const bytes = Buffer.from(await fetched.arrayBuffer());
    expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const list = await request(ctx.server).get('/api/v1/labs/my').set(authHeader(ctx.app, patient));
    expect(list.status).toBe(200);
    expect(list.body.items.some((item: { id: string }) => item.id === labId)).toBe(true);
  });

  it('accepts phone + full-name confirmation for family bookings', async () => {
    const response = await upload({
      patientPhone: patient.phone,
      patientFullName: patient.fullName,
      titleUz: 'MRT',
      titleRu: 'МРТ',
    });
    expect(response.status).toBe(201);
  });

  it('rejects phone/booking-code and phone/full-name mismatches', async () => {
    const wrongPhone = await upload({
      patientPhone: otherPatient.phone,
      bookingCode: appointment.bookingCode,
      titleUz: 'Qon tahlili',
      titleRu: 'Анализ крови',
    });
    expect(wrongPhone.status).toBe(403);
    expect(wrongPhone.body.error.code).toBe('LAB_PATIENT_MISMATCH');

    const wrongName = await upload({
      patientPhone: patient.phone,
      patientFullName: 'Someone Else',
      titleUz: 'Qon tahlili',
      titleRu: 'Анализ крови',
    });
    expect(wrongName.status).toBe(403);
    expect(wrongName.body.error.code).toBe('LAB_PATIENT_MISMATCH');
  });

  it('rejects non-PDF magic bytes and enforces ownership on download', async () => {
    const fake = await upload(
      {
        patientPhone: patient.phone,
        patientFullName: patient.fullName,
        titleUz: 'Fake',
        titleRu: 'Fake',
      },
      Buffer.from('<html>not a pfd</html>', 'utf8'),
    );
    expect(fake.status).toBe(400);
    expect(fake.body.error.code).toBe('LAB_FILE_NOT_PDF');

    const created = await upload({
      patientPhone: patient.phone,
      patientFullName: patient.fullName,
      titleUz: 'EGK',
      titleRu: 'ЭКГ',
    });
    expect(created.status).toBe(201);

    const forbidden = await request(ctx.server)
      .get(`/api/v1/labs/${created.body.id}/download`)
      .set(authHeader(ctx.app, otherPatient));
    expect(forbidden.status).toBe(404);
  });
});
