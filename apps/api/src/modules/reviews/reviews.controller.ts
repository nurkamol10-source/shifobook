import { Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  createReviewSchema,
  doctorIdParamSchema,
  type CreateReviewInput,
  type DoctorIdParam,
  type ReviewDto,
} from '@shifobook/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodBody, ZodParam } from '../../common/decorators/zod.decorators';
import type { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { ReviewsService } from './reviews.service';

@ApiTags('reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  @Roles('PATIENT')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Create a review for a COMPLETED appointment' })
  async create(
    @CurrentUser() user: JwtUser,
    @ZodBody(createReviewSchema) body: CreateReviewInput,
  ): Promise<ReviewDto> {
    return this.reviewsService.create(user.sub, body);
  }
}

@ApiTags('reviews')
@Controller('doctors')
export class DoctorReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get(':id/reviews')
  @ApiOperation({ summary: 'Verified reviews for a doctor' })
  @ApiParam({ name: 'id', description: 'Doctor cuid' })
  async list(@ZodParam(doctorIdParamSchema) params: DoctorIdParam): Promise<ReviewDto[]> {
    return this.reviewsService.listForDoctor(params.id);
  }
}
