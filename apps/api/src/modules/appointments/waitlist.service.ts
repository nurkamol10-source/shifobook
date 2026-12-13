import { Injectable } from '@nestjs/common';
import {
  tashkentDateKey,
  tashkentDateToUtcBounds,
  type WaitlistEntryDto,
  type WaitlistInput,
} from '@shifobook/shared';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class WaitlistService {
  constructor(private readonly prisma: PrismaService) {}

  async subscribe(patientId: string, input: WaitlistInput): Promise<WaitlistEntryDto> {
    const targetDate = tashkentDateToUtcBounds(input.targetDate).start;
    const existing = await this.prisma.waitlistEntry.findFirst({
      where: {
        patientId,
        doctorId: input.doctorId,
        targetDate,
        notified: false,
      },
    });
    const entry =
      existing ??
      (await this.prisma.waitlistEntry.create({
        data: { patientId, doctorId: input.doctorId, targetDate },
      }));

    return {
      id: entry.id,
      doctorId: entry.doctorId,
      targetDate: tashkentDateKey(entry.targetDate),
      notified: entry.notified,
      createdAt: entry.createdAt.toISOString(),
    };
  }
}
