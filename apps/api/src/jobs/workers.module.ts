import { Module } from '@nestjs/common';
import { AppointmentsModule } from '../modules/appointments/appointments.module';
import { TelegramModule } from '../modules/telegram/telegram.module';
import { JobsProcessor } from './jobs.processor';

@Module({
  imports: [AppointmentsModule, TelegramModule],
  providers: [JobsProcessor],
})
export class WorkersModule {}
