import { Module } from '@nestjs/common';
import { TelegramModule } from '../telegram/telegram.module';
import { ClinicLabsController, LabsController } from './labs.controller';
import { LabsService } from './labs.service';

@Module({
  imports: [TelegramModule],
  controllers: [LabsController, ClinicLabsController],
  providers: [LabsService],
  exports: [LabsService],
})
export class LabsModule {}
