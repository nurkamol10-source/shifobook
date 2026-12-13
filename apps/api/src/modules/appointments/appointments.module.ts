import { Module } from '@nestjs/common';
import { SlotLockService } from '../../common/slot-lock.service';
import { DoctorsModule } from '../doctors/doctors.module';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { WaitlistController } from './waitlist.controller';
import { WaitlistService } from './waitlist.service';

@Module({
  imports: [DoctorsModule],
  controllers: [AppointmentsController, WaitlistController],
  providers: [AppointmentsService, WaitlistService, SlotLockService],
  exports: [AppointmentsService, SlotLockService],
})
export class AppointmentsModule {}
