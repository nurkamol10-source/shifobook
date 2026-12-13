import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import {
  ACTIVE_APPOINTMENT_STATUSES,
  getSpecialty,
  tashkentDateKey,
  tashkentDateToUtcBounds,
  tashkentIsoWeekday,
  uzsToTiyin,
  type DoctorDetail,
  type DoctorSearchCard,
  type DoctorSearchInput,
  type DoctorSearchResponse,
  type DoctorSlot,
  type DoctorSlotsResponse,
} from '@shifobook/shared';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../prisma/prisma.service';
import {
  addDaysToTashkentDate,
  generateSlotsForDate,
  type AppointmentOccupancy,
  type ScheduleRuleInput,
  type TimeRange,
} from './slot-engine';

const SEARCH_HORIZON_DAYS = 7;
const MAX_SLOTS_PER_CARD = 6;
const MAX_SEARCH_CANDIDATES = 500;

const doctorInclude = {
  clinic: { select: { nameUz: true, nameRu: true } },
  branch: {
    select: {
      id: true,
      district: true,
      metroStation: true,
      addressUz: true,
      addressRu: true,
    },
  },
  services: { select: { id: true, nameUz: true, nameRu: true, priceTiyin: true, isPrimary: true } },
} satisfies Prisma.DoctorInclude;

interface RankedDoctor {
  card: DoctorSearchCard;
  firstSlotMs: number;
  minPriceTiyin: bigint;
  ratingAvg: number;
}

function groupByDoctor<T extends { doctorId: string }>(rows: readonly T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const bucket = map.get(row.doctorId);
    if (bucket) {
      bucket.push(row);
    } else {
      map.set(row.doctorId, [row]);
    }
  }
  return map;
}

function minPrice(services: readonly { priceTiyin: bigint }[]): bigint {
  let result: bigint | null = null;
  for (const service of services) {
    if (result === null || service.priceTiyin < result) {
      result = service.priceTiyin;
    }
  }
  return result ?? 0n;
}

@Injectable()
export class DoctorsService {
  private readonly minNoticeMinutes: number;

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    this.minNoticeMinutes = Number(configService.get<string>('BOOKING_MIN_NOTICE_MINUTES') ?? 30);
  }

  /**
   * Public doctor search. All matching doctors are loaded once, then schedule
   * rules, blocked intervals and active appointments are fetched in three batch
   * queries — never one query per doctor — before slots are generated in memory.
   */
  async search(input: DoctorSearchInput): Promise<DoctorSearchResponse> {
    const now = new Date();
    const today = tashkentDateKey(now);
    const startDate = input.date ?? today;
    const dateCount = input.date ? 1 : SEARCH_HORIZON_DAYS;
    const dates = Array.from({ length: dateCount }, (_, index) =>
      addDaysToTashkentDate(startDate, index),
    );
    const lastDate = dates.at(-1) ?? startDate;
    const rangeStart = tashkentDateToUtcBounds(startDate).start;
    const rangeEnd = tashkentDateToUtcBounds(lastDate).end;

    const maxPriceTiyin = input.maxPrice === undefined ? null : uzsToTiyin(input.maxPrice);
    const text = input.q?.trim();
    const textFilter: Prisma.DoctorWhereInput = text
      ? {
          OR: [
            { fullName: { contains: text, mode: 'insensitive' } },
            { specialtySlug: { contains: text, mode: 'insensitive' } },
            { clinic: { nameUz: { contains: text, mode: 'insensitive' } } },
            { clinic: { nameRu: { contains: text, mode: 'insensitive' } } },
            { branch: { nameUz: { contains: text, mode: 'insensitive' } } },
            { branch: { nameRu: { contains: text, mode: 'insensitive' } } },
          ],
        }
      : {};

    const where: Prisma.DoctorWhereInput = {
      isActive: true,
      clinic: { isActive: true },
      ...(input.specialty ? { specialtySlug: input.specialty } : {}),
      ...(input.district || input.metro
        ? {
            branch: {
              ...(input.district ? { district: input.district } : {}),
              ...(input.metro ? { metroStation: input.metro } : {}),
            },
          }
        : {}),
      ...(maxPriceTiyin === null
        ? {}
        : { services: { some: { priceTiyin: { lte: maxPriceTiyin } } } }),
      ...textFilter,
    };

    // `onlinePayment` is platform-wide: every marketplace doctor accepts Payme/Click.
    // There is no per-clinic flag in the blueprint schema, so the filter is a no-op.

    const doctors = await this.prisma.doctor.findMany({
      where,
      include: doctorInclude,
      take: MAX_SEARCH_CANDIDATES,
    });

    if (doctors.length === 0) {
      return { items: [], total: 0, page: input.page, limit: input.limit };
    }

    const doctorIds = doctors.map((doctor) => doctor.id);
    const [rules, blockedSlots, appointments] = await Promise.all([
      this.prisma.doctorScheduleRule.findMany({
        where: { doctorId: { in: doctorIds }, isActive: true },
        select: {
          doctorId: true,
          dayOfWeek: true,
          startTime: true,
          endTime: true,
          breakStart: true,
          breakEnd: true,
          isActive: true,
        },
      }),
      this.prisma.blockedSlot.findMany({
        where: {
          doctorId: { in: doctorIds },
          startAt: { lt: rangeEnd },
          endAt: { gt: rangeStart },
        },
        select: { doctorId: true, startAt: true, endAt: true },
      }),
      this.prisma.appointment.findMany({
        where: {
          doctorId: { in: doctorIds },
          slotStartAt: { lt: rangeEnd },
          slotEndAt: { gt: rangeStart },
          status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
        },
        select: {
          doctorId: true,
          slotStartAt: true,
          slotEndAt: true,
          status: true,
          holdExpiresAt: true,
        },
      }),
    ]);

    const rulesByDoctor = groupByDoctor(rules);
    const blockedByDoctor = groupByDoctor(blockedSlots);
    const appointmentsByDoctor = groupByDoctor(appointments);

    const ranked: RankedDoctor[] = doctors.map((doctor) => {
      const doctorRules = rulesByDoctor.get(doctor.id) ?? [];
      const blocked: TimeRange[] = (blockedByDoctor.get(doctor.id) ?? []).map((row) => ({
        startAt: row.startAt,
        endAt: row.endAt,
      }));
      const occupancy: AppointmentOccupancy[] = (appointmentsByDoctor.get(doctor.id) ?? []).map(
        (row) => ({
          slotStartAt: row.slotStartAt,
          slotEndAt: row.slotEndAt,
          status: row.status,
          holdExpiresAt: row.holdExpiresAt,
        }),
      );

      const slots: DoctorSlot[] = [];
      for (const date of dates) {
        if (slots.length >= MAX_SLOTS_PER_CARD) {
          break;
        }
        const weekday = tashkentIsoWeekday(date);
        const rule = doctorRules.find((item) => item.dayOfWeek === weekday) ?? null;
        const daySlots = generateSlotsForDate({
          date,
          slotDurationMin: doctor.slotDurationMin,
          rule,
          blockedSlots: blocked,
          appointments: occupancy,
          now,
          minNoticeMinutes: this.minNoticeMinutes,
        });
        slots.push(...daySlots.slice(0, MAX_SLOTS_PER_CARD - slots.length));
      }

      const specialty = getSpecialty(doctor.specialtySlug);
      const price = minPrice(doctor.services);
      const primaryService =
        doctor.services.find((service) => service.isPrimary) ??
        doctor.services.reduce<(typeof doctor.services)[number] | null>(
          (best, service) => (best === null || service.priceTiyin < best.priceTiyin ? service : best),
          null,
        );
      const firstSlotMs = slots.length > 0 ? new Date(slots[0]?.startAt ?? 0).getTime() : Infinity;

      const card: DoctorSearchCard = {
        id: doctor.id,
        fullName: doctor.fullName,
        avatarUrl: doctor.avatarUrl,
        specialtySlug: doctor.specialtySlug,
        specialtyName: {
          uz: specialty?.uz ?? doctor.specialtySlug,
          ru: specialty?.ru ?? doctor.specialtySlug,
          en: specialty?.en ?? doctor.specialtySlug,
        },
        experienceYears: doctor.experienceYears,
        clinicId: doctor.clinicId,
        clinicName: {
          uz: doctor.clinic.nameUz,
          ru: doctor.clinic.nameRu,
          en: doctor.clinic.nameUz,
        },
        branch: {
          id: doctor.branch.id,
          district: doctor.branch.district,
          metroStation: doctor.branch.metroStation,
          address: { uz: doctor.branch.addressUz, ru: doctor.branch.addressRu },
        },
        ratingAvg: doctor.ratingAvg,
        reviewCount: doctor.reviewCount,
        priceTiyin: price.toString(),
        primaryServiceId: primaryService?.id ?? '',
        slots,
      };

      return {
        card,
        firstSlotMs,
        minPriceTiyin: price,
        ratingAvg: doctor.ratingAvg,
      };
    });

    const filtered = input.availableToday
      ? ranked.filter((item) =>
          item.card.slots.some((slot) => tashkentDateKey(slot.startAt) === startDate),
        )
      : ranked;

    filtered.sort((a, b) => {
      switch (input.sort) {
        case 'cheapest': {
          if (a.minPriceTiyin !== b.minPriceTiyin) {
            return a.minPriceTiyin < b.minPriceTiyin ? -1 : 1;
          }
          return a.firstSlotMs - b.firstSlotMs;
        }
        case 'rating': {
          if (a.ratingAvg !== b.ratingAvg) {
            return b.ratingAvg - a.ratingAvg;
          }
          return a.firstSlotMs - b.firstSlotMs;
        }
        case 'nearest':
        default: {
          if (a.firstSlotMs !== b.firstSlotMs) {
            return a.firstSlotMs - b.firstSlotMs;
          }
          return b.ratingAvg - a.ratingAvg;
        }
      }
    });

    const offset = (input.page - 1) * input.limit;
    const items = filtered.slice(offset, offset + input.limit).map((item) => item.card);

    return {
      items,
      total: filtered.length,
      page: input.page,
      limit: input.limit,
    };
  }

  /** GET /doctors/:id — public profile used by the patient web SEO pages. */
  async getById(doctorId: string): Promise<DoctorDetail> {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id: doctorId, isActive: true, clinic: { isActive: true } },
      include: {
        clinic: {
          select: { id: true, slug: true, nameUz: true, nameRu: true, isVerified: true },
        },
        branch: {
          select: {
            id: true,
            nameUz: true,
            nameRu: true,
            district: true,
            metroStation: true,
            addressUz: true,
            addressRu: true,
            phone: true,
            lat: true,
            lng: true,
          },
        },
        services: {
          orderBy: [{ isPrimary: 'desc' }, { priceTiyin: 'asc' }],
          select: {
            id: true,
            nameUz: true,
            nameRu: true,
            priceTiyin: true,
            durationMin: true,
            isPrimary: true,
            isHomeVisitAvailable: true,
            homeVisitFeeTiyin: true,
          },
        },
      },
    });

    if (!doctor) {
      throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Doctor not found');
    }

    const specialty = getSpecialty(doctor.specialtySlug);
    return {
      id: doctor.id,
      fullName: doctor.fullName,
      avatarUrl: doctor.avatarUrl,
      specialtySlug: doctor.specialtySlug,
      specialtyName: {
        uz: specialty?.uz ?? doctor.specialtySlug,
        ru: specialty?.ru ?? doctor.specialtySlug,
        en: specialty?.en ?? doctor.specialtySlug,
      },
      experienceYears: doctor.experienceYears,
      bio: { uz: doctor.bioUz, ru: doctor.bioRu },
      ratingAvg: doctor.ratingAvg,
      reviewCount: doctor.reviewCount,
      clinic: {
        id: doctor.clinic.id,
        slug: doctor.clinic.slug,
        name: {
          uz: doctor.clinic.nameUz,
          ru: doctor.clinic.nameRu,
          en: doctor.clinic.nameUz,
        },
        isVerified: doctor.clinic.isVerified,
      },
      branch: {
        id: doctor.branch.id,
        name: { uz: doctor.branch.nameUz, ru: doctor.branch.nameRu },
        district: doctor.branch.district,
        metroStation: doctor.branch.metroStation,
        address: { uz: doctor.branch.addressUz, ru: doctor.branch.addressRu },
        phone: doctor.branch.phone,
        lat: doctor.branch.lat,
        lng: doctor.branch.lng,
      },
      services: doctor.services.map((service) => ({
        id: service.id,
        name: { uz: service.nameUz, ru: service.nameRu },
        priceTiyin: service.priceTiyin.toString(),
        durationMin: service.durationMin,
        isPrimary: service.isPrimary,
        isHomeVisitAvailable: service.isHomeVisitAvailable,
        homeVisitFeeTiyin: service.homeVisitFeeTiyin?.toString() ?? null,
      })),
    };
  }

  /** GET /doctors/:id/slots?date=YYYY-MM-DD — full available slot list for one day. */
  async getSlotsForDate(doctorId: string, date: string): Promise<DoctorSlotsResponse> {
    const now = new Date();
    const { start, end } = tashkentDateToUtcBounds(date);
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: doctorId },
      select: {
        id: true,
        slotDurationMin: true,
        isActive: true,
        scheduleRules: {
          where: { isActive: true },
          select: {
            dayOfWeek: true,
            startTime: true,
            endTime: true,
            breakStart: true,
            breakEnd: true,
            isActive: true,
          },
        },
        blockedSlots: {
          where: { startAt: { lt: end }, endAt: { gt: start } },
          select: { startAt: true, endAt: true },
        },
        appointments: {
          where: {
            slotStartAt: { lt: end },
            slotEndAt: { gt: start },
            status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
          },
          select: {
            slotStartAt: true,
            slotEndAt: true,
            status: true,
            holdExpiresAt: true,
          },
        },
      },
    });

    if (!doctor || !doctor.isActive) {
      throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Doctor not found');
    }

    const weekday = tashkentIsoWeekday(date);
    const rule: ScheduleRuleInput | null =
      doctor.scheduleRules.find((item) => item.dayOfWeek === weekday) ?? null;

    const slots = generateSlotsForDate({
      date,
      slotDurationMin: doctor.slotDurationMin,
      rule,
      blockedSlots: doctor.blockedSlots,
      appointments: doctor.appointments,
      now,
      minNoticeMinutes: this.minNoticeMinutes,
    });

    return { doctorId: doctor.id, date, slots };
  }
}
