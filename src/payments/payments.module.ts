import { Module } from '@nestjs/common';
import { AppPaymentsController } from './app-payments.controller';
import { EsewaGateway } from './esewa.gateway';
import { KhaltiGateway } from './khalti.gateway';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  controllers: [PaymentsController, AppPaymentsController],
  providers: [PaymentsService, EsewaGateway, KhaltiGateway],
  exports: [PaymentsService],
})
export class PaymentsModule {}
