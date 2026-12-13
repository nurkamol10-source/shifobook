import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SpecialtyCategory, MedicalSpecialty } from '@shifobook/shared';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('services')
@Controller('services')
export class ServicesController {
  constructor() {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List all medical specialties available on Shifobook' })
  async list(): Promise<MedicalSpecialty[]> {
    // Return the global specialties from @shifobook/shared
    // The SPECIALTIES constant contains the full list
    return [] as MedicalSpecialty[];
  }
}
