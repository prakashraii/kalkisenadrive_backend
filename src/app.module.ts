import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { MailModule } from './mail/mail.module';
import { AppAuthModule } from './app-auth/app-auth.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { UsersModule } from './users/users.module';
import { DonationsModule } from './donations/donations.module';
import { MembershipsModule } from './memberships/memberships.module';
import { ClinicsModule } from './clinics/clinics.module';
import { DoctorsModule } from './doctors/doctors.module';
import { DriversModule } from './drivers/drivers.module';
import { BooksModule } from './books/books.module';
import { VideosModule } from './videos/videos.module';
import { PaymentsModule } from './payments/payments.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AppUserModule } from './app-user/app-user.module';
import { SosModule } from './sos/sos.module';
import { UploadsModule } from './uploads/uploads.module';

@Module({
  controllers: [AppController],
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    PrismaModule,
    RedisModule,
    MailModule,
    AuthModule,
    AppAuthModule,
    PaymentsModule,
    DashboardModule,
    UsersModule,
    DonationsModule,
    MembershipsModule,
    ClinicsModule,
    DoctorsModule,
    DriversModule,
    BooksModule,
    VideosModule,
    NotificationsModule,
    SosModule,
    AppUserModule,
    UploadsModule,
  ],
})
export class AppModule {}
