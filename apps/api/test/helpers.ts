import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { Prisma, User, UserRole } from '@prisma/client';
import { tashkentDateKey } from '@shifobook/shared';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { ZodValidationPipe } from '../src/common/pipes/zod-validation.pipe';
import { DoctorsService } from '../src/modules/doctors/doctors.service';
import { PrismaService } from '../src/prisma/prisma.service';

const DAY_MS = 86_400_000;

export interface TestContext {
  app: INestApplication;
  prisma: PrismaService;
  config: ConfigService;
  server: ReturnType<INestApplication['getHttpServer']>;
}

export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ rawBody: true });
  const config = app.get(ConfigService);
  const prefix = (config.get<string>('API_PREFIX') ?? '/api/v1').replace(/^\/+|\/+$/g, '');

  app.setGlobalPrefix(prefix);
  app.use(cookieParser());
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();

  return { app, prisma: app.get(PrismaService), config, server: app.getHttpServer() };
}

export function authHeader(app: INestApplication, user: User): { Authorization: string } {
  const token = app.get(JwtService).sign({
    sub: user.id,
    phone: user.phone,
    role: user.role,
    clinicId: user.clinicId,
    telegramId: user.telegramId,
    typ: 'access',
  });
  return { Authorization: `Bearer ${token}` };
}

let phoneCounter = 0;

export function uniquePhone(): string {
  phoneCounter += 1;
  const suffix = String((Date.now() + phoneCounter * 7919) % 10_000_000).padStart(7, '0');
  return `+99890${suffix}`;
}

export async function createUser(
  prisma: PrismaService,
  overrides: Partial<Prisma.UserUncheckedCreateInput> & { role?: UserRole } = {},
): Promise<User> {
  return prisma.user.create({
    data: {
      phone: overrides.phone ?? uniquePhone(),
      fullName: overrides.fullName ?? 'Test Patient',
      role: overrides.role ?? 'PATIENT',
      language: overrides.language ?? 'UZ',
      clinicId: overrides.clinicId ?? null,
      telegramId: overrides.telegramId ?? null,
    },
  });
}

export interface BookableSlot {
  doctorId: string;
  serviceId: string;
  slotStartAt: string;
  priceTiyin: bigint;
  doctorName: string;
  clinicId: string;
}

/** Finds the first live slot for one of the seeded doctors, scanning 14 days. */
export async function pickBookableSlot(
  app: INestApplication,
  prisma: PrismaService,
  doctorIndex = 0,
): Promise<BookableSlot> {
  const doctors = await prisma.doctor.findMany({
    where: { isActive: true, clinic: { isActive: true } },
    include: { services: true },
    orderBy: { id: 'asc' },
    take: 10,
  });
  const doctor = doctors[doctorIndex % doctors.length];
  if (!doctor) {
    throw new Error('Seed data is missing doctors');
  }
  const service = doctor.services.find((item) => item.isPrimary) ?? doctor.services[0];
  if (!service) {
    throw new Error(`Doctor ${doctor.id} has no services`);
  }

  const doctorsService = app.get(DoctorsService);
  for (let day = 0; day < 14; day += 1) {
    const dateKey = tashkentDateKey(new Date(Date.now() + day * DAY_MS));
    const response = await doctorsService.getSlotsForDate(doctor.id, dateKey);
    const slot = response.slots[0];
    if (slot) {
      return {
        doctorId: doctor.id,
        serviceId: service.id,
        slotStartAt: slot.startAt,
        priceTiyin: service.priceTiyin,
        doctorName: doctor.fullName,
        clinicId: doctor.clinicId,
      };
    }
  }
  throw new Error('No bookable slot found in the next 14 days');
}

export function appointmentBody(
  slot: BookableSlot,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    doctorId: slot.doctorId,
    serviceId: slot.serviceId,
    slotStartAt: slot.slotStartAt,
    patientName: 'Test Patient',
    patientPhone: uniquePhone(),
    paymentProvider: 'AT_CLINIC',
    visitType: 'IN_CLINIC',
    ...overrides,
  };
}

export async function bookAppointment(
  ctx: TestContext,
  user: User,
  body: Record<string, unknown>,
): Promise<request.Response> {
  return request(ctx.server).post('/api/v1/appointments').set(authHeader(ctx.app, user)).send(body);
}

export async function cleanupTestData(
  prisma: PrismaService,
  patientIds: readonly string[],
  staffIds: readonly string[] = [],
): Promise<void> {
  const allUserIds = [...patientIds, ...staffIds];
  if (allUserIds.length === 0) {
    return;
  }

  const appointments = await prisma.appointment.findMany({
    where: { patientId: { in: [...patientIds] } },
    select: { id: true },
  });
  const appointmentIds = appointments.map((appointment) => appointment.id);

  if (appointmentIds.length > 0) {
    await prisma.review.deleteMany({ where: { appointmentId: { in: appointmentIds } } });
    await prisma.paymentTransaction.deleteMany({
      where: { appointmentId: { in: appointmentIds } },
    });
    await prisma.appointment.deleteMany({ where: { id: { in: appointmentIds } } });
  }

  await prisma.review.deleteMany({ where: { patientId: { in: [...patientIds] } } });
  await prisma.waitlistEntry.deleteMany({ where: { patientId: { in: [...patientIds] } } });
  await prisma.labResult.deleteMany({ where: { patientId: { in: [...patientIds] } } });
  await prisma.user.deleteMany({ where: { id: { in: allUserIds } } });
}

/** Restores denormalized doctor rating after a review test mutates it. */
export async function restoreDoctorRating(prisma: PrismaService, doctorId: string): Promise<void> {
  const aggregate = await prisma.review.aggregate({
    where: { doctorId },
    _avg: { rating: true },
    _count: { rating: true },
  });
  await prisma.doctor.update({
    where: { id: doctorId },
    data: {
      ratingAvg: aggregate._avg.rating ?? 5,
      reviewCount: aggregate._count.rating,
    },
  });
}
