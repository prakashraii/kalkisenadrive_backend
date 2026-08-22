import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaymentsService } from './payments.service';
import { PaymentQueryDto, UpsertBankAccountDto } from './dto/payment.dto';

@ApiTags('admin-payments')
@AdminAuth()
@Controller('admin')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('payments')
  list(@Query() query: PaymentQueryDto) {
    return this.payments.list(query);
  }

  @Get('payments/:id')
  get(@Param('id') id: string) {
    return this.payments.get(id);
  }

  @Patch('payments/:id/approve')
  approve(@Param('id') id: string) {
    return this.payments.approve(id);
  }

  @Patch('payments/:id/reject')
  reject(@Param('id') id: string) {
    return this.payments.reject(id);
  }

  @Get('bank-accounts')
  banks() {
    return this.payments.listBanks();
  }

  @Get('bank-accounts/:id')
  bank(@Param('id') id: string) {
    return this.payments.getBank(id);
  }

  @Post('bank-accounts')
  createBank(@Body() dto: UpsertBankAccountDto) {
    return this.payments.createBank(dto);
  }

  @Patch('bank-accounts/:id')
  updateBank(@Param('id') id: string, @Body() dto: UpsertBankAccountDto) {
    return this.payments.updateBank(id, dto);
  }

  @Delete('bank-accounts/:id')
  removeBank(@Param('id') id: string) {
    return this.payments.removeBank(id);
  }
}
