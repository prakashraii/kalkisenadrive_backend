import { Module } from '@nestjs/common';
import { BooksModule } from '../books/books.module';
import { DriversModule } from '../drivers/drivers.module';
import { PaymentsModule } from '../payments/payments.module';
import { SosModule } from '../sos/sos.module';
import { AppUserController } from './app-user.controller';
import { AppUserService } from './app-user.service';

@Module({
  imports: [PaymentsModule, BooksModule, SosModule, DriversModule],
  controllers: [AppUserController],
  providers: [AppUserService],
})
export class AppUserModule {}
