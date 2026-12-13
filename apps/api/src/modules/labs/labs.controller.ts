import { Controller, Get, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  labIdParamSchema,
  labUploadMetaSchema,
  type LabDownloadResponse,
  type LabIdParam,
  type LabListResponse,
  type LabResultDto,
  type LabUploadMeta,
} from '@shifobook/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AppError } from '../../common/errors/app-error';
import { ZodBody, ZodParam } from '../../common/decorators/zod.decorators';
import type { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { LabsService, type UploadedPdf } from './labs.service';

@ApiTags('labs')
@ApiBearerAuth('access-token')
@Controller('labs')
@Roles('PATIENT')
export class LabsController {
  constructor(private readonly labsService: LabsService) {}

  @Get('my')
  @ApiOperation({ summary: 'List the authenticated patient’s lab results' })
  async my(@CurrentUser() user: JwtUser): Promise<LabListResponse> {
    return this.labsService.listMine(user.sub);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Fresh 60-second presigned download URL' })
  @ApiParam({ name: 'id', description: 'Lab result cuid' })
  async download(
    @CurrentUser() user: JwtUser,
    @ZodParam(labIdParamSchema) params: LabIdParam,
  ): Promise<LabDownloadResponse> {
    return this.labsService.download(user.sub, params.id);
  }
}

@ApiTags('clinic-labs')
@ApiBearerAuth('access-token')
@Controller('clinic/labs')
@Roles('CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'SUPER_ADMIN')
export class ClinicLabsController {
  constructor(private readonly labsService: LabsService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 15 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload a private lab PDF (2-factor patient match required)',
    description:
      'Requires patientPhone + bookingCode, or patientPhone + patientFullName. Validates ' +
      '%PDF- magic bytes, 15 MB cap, private SSE storage, and pushes to Telegram when enabled.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'patientPhone', 'titleUz', 'titleRu'],
      properties: {
        file: { type: 'string', format: 'binary' },
        patientPhone: { type: 'string', example: '+998901234567' },
        bookingCode: { type: 'string', example: 'SB-48291' },
        patientFullName: { type: 'string', example: 'Aziz Karimov' },
        titleUz: { type: 'string', example: 'Qon tahlili' },
        titleRu: { type: 'string', example: 'Анализ крови' },
      },
    },
  })
  async upload(
    @CurrentUser() user: JwtUser,
    @ZodBody(labUploadMetaSchema) body: LabUploadMeta,
    @UploadedFile() file: UploadedPdf | undefined,
  ): Promise<LabResultDto> {
    if (!file) {
      throw new AppError(400, 'LAB_FILE_REQUIRED', 'A PDF file is required');
    }
    return this.labsService.upload(user, body, file);
  }
}
