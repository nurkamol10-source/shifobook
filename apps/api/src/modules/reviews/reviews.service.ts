import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { reviewSchema, type CreateReviewInput, type ReviewDto } from '@shifobook/shared';
import { AppError } from '../../common/errors/app-error';
import { isUniqueViolation } from '../../common/prisma-errors';
import { PrismaService } from '../../prisma/prisma.service';

const reviewInclude = {
  patient: { select: { fullName: true } },
  appointment: { select: { service: { select: { nameUz: true, nameRu: true } } } },
} satisfies Prisma.ReviewInclude;

type ReviewRow = Prisma.ReviewGetPayload<{ include: typeof reviewInclude }>;

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Strictly gated by a COMPLETED appointment owned by the patient. */
  async create(patientId: string, input: CreateReviewInput): Promise<ReviewDto> {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: input.appointmentId, patientId },
      include: { service: { select: { nameUz: true, nameRu: true } } },
    });
    if (!appointment) {
      throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
    }
    if (appointment.status !== 'COMPLETED') {
      throw new AppError(
        409,
        'REVIEW_NOT_ELIGIBLE',
        'Reviews are only allowed after a completed visit',
      );
    }

    try {
      const review = await this.prisma.$transaction(async (tx) => {
        const created = await tx.review.create({
          data: {
            appointmentId: appointment.id,
            patientId,
            doctorId: appointment.doctorId,
            rating: input.rating,
            comment: input.comment ?? null,
          },
          include: reviewInclude,
        });

        const aggregate = await tx.review.aggregate({
          where: { doctorId: appointment.doctorId },
          _avg: { rating: true },
          _count: { rating: true },
        });
        await tx.doctor.update({
          where: { id: appointment.doctorId },
          data: {
            ratingAvg: aggregate._avg.rating ?? 5,
            reviewCount: aggregate._count.rating,
          },
        });
        return created;
      });

      return this.toDto(review);
    } catch (error) {
      if (isUniqueViolation(error, 'appointmentId')) {
        throw new AppError(409, 'REVIEW_ALREADY_EXISTS', 'This visit already has a review');
      }
      throw error;
    }
  }

  async listForDoctor(doctorId: string): Promise<ReviewDto[]> {
    const rows = await this.prisma.review.findMany({
      where: { doctorId },
      include: reviewInclude,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((row) => this.toDto(row));
  }

  private toDto(row: ReviewRow): ReviewDto {
    return reviewSchema.parse({
      id: row.id,
      patientName: row.patient.fullName,
      rating: row.rating,
      comment: row.comment,
      serviceNameUz: row.appointment.service.nameUz,
      serviceNameRu: row.appointment.service.nameRu,
      isVerified: row.isVerified,
      createdAt: row.createdAt.toISOString(),
    });
  }
}
