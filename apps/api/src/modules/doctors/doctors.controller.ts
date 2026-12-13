import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  doctorIdParamSchema,
  doctorSearchSchema,
  doctorSlotsQuerySchema,
  SPECIALTY_SLUGS,
  TASHKENT_DISTRICT_SLUGS,
  TASHKENT_METRO_STATION_SLUGS,
  type DoctorDetail,
  type DoctorIdParam,
  type DoctorSearchInput,
  type DoctorSearchResponse,
  type DoctorSlotsQuery,
  type DoctorSlotsResponse,
} from '@shifobook/shared';
import { Public } from '../../common/decorators/public.decorator';
import { ZodParam, ZodQuery } from '../../common/decorators/zod.decorators';
import { DoctorsService } from './doctors.service';

@ApiTags('doctors')
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctorsService: DoctorsService) {}

  @Public()
  @Get('search')
  @ApiOperation({
    summary: 'Search doctors with up to 6 live slots each',
    description:
      'Batch-computes the next available Asia/Tashkent slots for every matching doctor. ' +
      'Money is returned as integer tiyin in a decimal string.',
  })
  @ApiQuery({ name: 'q', required: false, description: 'Name, specialty, clinic or branch' })
  @ApiQuery({ name: 'specialty', required: false, enum: SPECIALTY_SLUGS })
  @ApiQuery({ name: 'district', required: false, enum: TASHKENT_DISTRICT_SLUGS })
  @ApiQuery({ name: 'metro', required: false, enum: TASHKENT_METRO_STATION_SLUGS })
  @ApiQuery({ name: 'date', required: false, example: '2026-05-14' })
  @ApiQuery({ name: 'maxPrice', required: false, description: 'Maximum price in whole UZS' })
  @ApiQuery({ name: 'availableToday', required: false, type: Boolean })
  @ApiQuery({
    name: 'onlinePayment',
    required: false,
    type: Boolean,
    description:
      'Accepted for compatibility. All marketplace doctors support Payme/Click; the blueprint schema has no per-clinic flag.',
  })
  @ApiQuery({ name: 'sort', required: false, enum: ['nearest', 'cheapest', 'rating'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async search(
    @ZodQuery(doctorSearchSchema) query: DoctorSearchInput,
  ): Promise<DoctorSearchResponse> {
    return this.doctorsService.search(query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({
    summary: 'Public doctor profile',
    description:
      'Full profile with clinic, branch, fixed UZS services (tiyin strings) and verified rating.',
  })
  @ApiParam({ name: 'id', description: 'Doctor cuid' })
  async detail(@ZodParam(doctorIdParamSchema) params: DoctorIdParam): Promise<DoctorDetail> {
    return this.doctorsService.getById(params.id);
  }

  @Public()
  @Get(':id/slots')
  @ApiOperation({ summary: 'Available slots for one doctor on a Tashkent calendar date' })
  @ApiParam({ name: 'id', description: 'Doctor cuid' })
  @ApiQuery({ name: 'date', required: true, example: '2026-05-14' })
  async slots(
    @ZodParam(doctorIdParamSchema) params: DoctorIdParam,
    @ZodQuery(doctorSlotsQuerySchema) query: DoctorSlotsQuery,
  ): Promise<DoctorSlotsResponse> {
    return this.doctorsService.getSlotsForDate(params.id, query.date);
  }
}
