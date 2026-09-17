import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MembershipsModule } from '../memberships/memberships.module';
import { AppDoctorsController } from './app-doctors.controller';
import { DoctorsController } from './doctors.controller';
import { DoctorsService } from './doctors.service';

@Module({
  imports: [AuthModule, MembershipsModule],
  controllers: [DoctorsController, AppDoctorsController],
  providers: [DoctorsService],
})
export class DoctorsModule {}
