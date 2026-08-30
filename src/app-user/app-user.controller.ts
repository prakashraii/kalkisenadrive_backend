import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { UserAuth } from '../common/decorators/auth.decorators';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { CreateSosDto } from '../sos/dto/sos.dto';
import { SosService } from '../sos/sos.service';
import { AppUserService } from './app-user.service';
import {
  AppBookOrderDto,
  AppDonateDto,
  AppDriverApplyDto,
  AppMembershipDto,
  WalletTopupDto,
} from './dto/app-user.dto';

@ApiTags('app')
@UserAuth()
@Controller('app')
export class AppUserController {
  constructor(
    private readonly app: AppUserService,
    private readonly sos: SosService,
  ) {}

  @Get('home')
  home() {
    return this.app.home();
  }

  @Post('donate')
  @ApiBody({ type: AppDonateDto })
  donate(@CurrentUser() user: { sub: string }, @Body() dto: AppDonateDto) {
    return this.app.donate(user.sub, dto);
  }

  @Get('membership-plans')
  plans() {
    return this.app.plans();
  }

  @Get('memberships')
  mine(@CurrentUser() user: { sub: string }) {
    return this.app.myMemberships(user.sub);
  }

  @Post('memberships')
  @ApiBody({ type: AppMembershipDto })
  join(@CurrentUser() user: { sub: string }, @Body() dto: AppMembershipDto) {
    return this.app.joinMembership(user.sub, dto);
  }

  @Get('books')
  books(@Query() query: PaginationQueryDto) {
    return this.app.listBooks(query);
  }

  @Get('books/:id')
  book(@Param('id') id: string) {
    return this.app.getBook(id);
  }

  @Post('book-orders')
  @ApiBody({ type: AppBookOrderDto })
  orderBook(@CurrentUser() user: { sub: string }, @Body() dto: AppBookOrderDto) {
    return this.app.orderBook(user.sub, dto);
  }

  @Get('clinics')
  clinics() {
    return this.app.clinics();
  }

  @Post('clinics/:id/enroll')
  enroll(@CurrentUser() user: { sub: string }, @Param('id') id: string) {
    return this.app.enrollClinic(user.sub, id);
  }

  @Post('driver-registrations')
  @ApiBody({ type: AppDriverApplyDto })
  apply(@CurrentUser() user: { sub: string }, @Body() dto: AppDriverApplyDto) {
    return this.app.applyDriver(user.sub, dto);
  }

  @Get('driver-registrations/me')
  myDriver(@CurrentUser() user: { sub: string }) {
    return this.app.myDriverRegistration(user.sub);
  }

  @Get('videos')
  videos() {
    return this.app.videos();
  }

  @Get('payment-methods')
  paymentMethods() {
    return this.app.paymentMethods();
  }

  @Get('wallet')
  wallet(@CurrentUser() user: { sub: string }) {
    return this.app.wallet(user.sub);
  }

  @Post('wallet/topup')
  @ApiBody({ type: WalletTopupDto })
  topup(@CurrentUser() user: { sub: string }, @Body() dto: WalletTopupDto) {
    return this.app.topup(user.sub, dto);
  }

  @Post('sos')
  @ApiBody({ type: CreateSosDto })
  sendSos(@CurrentUser() user: { sub: string }, @Body() dto: CreateSosDto) {
    return this.sos.create(user.sub, dto);
  }
}
