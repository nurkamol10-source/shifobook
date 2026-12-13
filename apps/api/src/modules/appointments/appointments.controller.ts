import { Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  appointmentIdSchema,
  cancelAppointmentSchema,
  createAppointmentSchema,
  rescheduleAppointmentSchema,
  type AppointmentIdParam,
  type AppointmentListResponse,
  type CancelAppointmentInput,
  type CreateAppointmentInput,
  type CreateAppointmentResponse,
  type RescheduleAppointmentInput,
} from '@shifobook/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodBody, ZodParam } from '../../common/decorators/zod.decorators';
import type { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { AppointmentsService, type CancelResult } from './appointments.service';

@ApiTags('appointments')
@ApiBearerAuth('access-token')
@Controller('appointments')
@Roles('PATIENT')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Post()
  @ApiOperation({
    summary: 'Create an appointment',
    description:
      'AT_CLINIC → CONFIRMED/UNPAID. PAYME/CLICK → PENDING_PAYMENT with a 10-minute hold and ' +
      'a checkout URL. Redis is only a pre-filter; uniq_active_doctor_slot is authoritative.',
  })
  async create(
    @CurrentUser() user: JwtUser,
    @ZodBody(createAppointmentSchema) body: CreateAppointmentInput,
  ): Promise<CreateAppointmentResponse> {
    return this.appointmentsService.create(user.sub, body);
  }

  @Get('my')
  @ApiOperation({ summary: 'Upcoming and past bookings for the authenticated patient' })
  async my(@CurrentUser() user: JwtUser): Promise<AppointmentListResponse> {
    return this.appointmentsService.listMine(user.sub);
  }

  @Patch(':id/reschedule')
  @ApiOperation({ summary: 'Atomically move a booking to a new slot (>4h before the visit)' })
  @ApiParam({ name: 'id', description: 'Appointment cuid' })
  async reschedule(
    @CurrentUser() user: JwtUser,
    @ZodParam(appointmentIdSchema) params: AppointmentIdParam,
    @ZodBody(rescheduleAppointmentSchema) body: RescheduleAppointmentInput,
  ) {
    return {
      appointment: await this.appointmentsService.reschedule(user.sub, params.id, body),
    };
  }

  @Post(':id/cancel')
  @ApiOperation({
    summary: 'Cancel a booking',
    description:
      'Paid bookings cancelled more than 4 hours before the visit are refunded 100%. The slot ' +
      'frees immediately and matching waitlist entries are notified.',
  })
  @ApiParam({ name: 'id', description: 'Appointment cuid' })
  async cancel(
    @CurrentUser() user: JwtUser,
    @ZodParam(appointmentIdSchema) params: AppointmentIdParam,
    @ZodBody(cancelAppointmentSchema) body: CancelAppointmentInput,
  ): Promise<CancelResult> {
    return this.appointmentsService.cancel(user.sub, params.id, body.reason, 'PATIENT');
  }
}
