import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { BooksController } from './books.controller';
import { BooksService } from './books.service';

@Module({
  imports: [PaymentsModule],
  controllers: [BooksController],
  providers: [BooksService],
  exports: [BooksService],
})
export class BooksModule {}
