import { Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { UserAuth } from '../common/decorators/auth.decorators';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { paymentReturnDeepLink } from './payment-config';
import { PaymentsService } from './payments.service';

@ApiTags('app-payments')
@Controller('app/payments')
export class AppPaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly config: ConfigService,
  ) {}

  @Get('esewa/return')
  async esewaReturn(@Query('data') data: string, @Res() res: Response) {
    try {
      const result = await this.payments.handleEsewaReturn(data);
      return res.redirect(result.redirect);
    } catch {
      return res.redirect(paymentReturnDeepLink(this.config, '', 'FAILED'));
    }
  }

  @Get('khalti/return')
  async khaltiReturn(
    @Query('pidx') pidx: string,
    @Query('purchase_order_id') purchaseOrderId: string,
    @Res() res: Response,
  ) {
    try {
      const result = await this.payments.handleKhaltiReturn(pidx, purchaseOrderId);
      return res.redirect(result.redirect);
    } catch {
      return res.redirect(paymentReturnDeepLink(this.config, '', 'FAILED'));
    }
  }

  @UserAuth()
  @Get(':id')
  get(@CurrentUser() user: { sub: string }, @Param('id') id: string) {
    return this.payments.getForUser(id, user.sub);
  }

  @UserAuth()
  @Post(':id/verify')
  verify(@CurrentUser() user: { sub: string }, @Param('id') id: string) {
    return this.payments.verifyForUser(id, user.sub);
  }
}
