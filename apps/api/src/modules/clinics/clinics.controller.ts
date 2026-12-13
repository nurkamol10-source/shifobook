import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

@ApiTags('clinics')
@Controller('clinics')
export class ClinicsController {
  constructor(private readonly clinicsService: ClinicsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List all clinics with branches and services' })
  @ApiQuery({ name: 'search', required: false, description: 'Search in clinic name or branch address' })
  async list() {
    return this.clinicsService.listAll();
  }
}
