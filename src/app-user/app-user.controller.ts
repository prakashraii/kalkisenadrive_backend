import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { DriverDocumentKind } from '@prisma/client';
import { memoryStorage } from 'multer';
import { UserAuth } from '../common/decorators/auth.decorators';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { CreateSosDto } from '../sos/dto/sos.dto';
import { SosService } from '../sos/sos.service';
import { ScanMembershipDto } from '../memberships/dto/membership.dto';
import { MembershipsService } from '../memberships/memberships.service';
import { AppUserService } from './app-user.service';
import {
  AppBookOrderDto,
  AppDonateDto,
  AppDriverApplyDto,
  AppDriverDocumentFileDto,
  AppDriverDocumentUploadDto,
  AppMembershipDto,
  AppRateBookDto,
  WalletTopupDto,
} from './dto/app-user.dto';

@ApiTags('app')
@UserAuth()
@Controller('app')
export class AppUserController {
  constructor(
    private readonly app: AppUserService,
    private readonly sos: SosService,
    private readonly memberships: MembershipsService,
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

  @Get('memberships/id-card')
  @ApiOperation({ summary: 'Get my membership ID card, QR payload, and scan history' })
  idCard(@CurrentUser() user: { sub: string }) {
    return this.memberships.getIdCard(user.sub);
  }

  @Post('memberships/scan')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Scan a membership QR and return the member ID card' })
  @ApiBody({ type: ScanMembershipDto })
  scan(@CurrentUser() user: { sub: string }, @Body() dto: ScanMembershipDto) {
    return this.memberships.scan(user.sub, dto.qrPayload);
  }

  @Post('memberships')
  @ApiBody({ type: AppMembershipDto })
  join(@CurrentUser() user: { sub: string }, @Body() dto: AppMembershipDto) {
    return this.app.joinMembership(user.sub, dto);
  }

  @Get('books')
  books(@CurrentUser() user: { sub: string }, @Query() query: PaginationQueryDto) {
    return this.app.listBooks(query, user.sub);
  }

  @Get('books/:id')
  book(@CurrentUser() user: { sub: string }, @Param('id') id: string) {
    return this.app.getBook(id, user.sub);
  }

  @Post('books/:id/rate')
  @ApiBody({ type: AppRateBookDto })
  rateBook(
    @CurrentUser() user: { sub: string },
    @Param('id') id: string,
    @Body() dto: AppRateBookDto,
  ) {
    return this.app.rateBook(user.sub, id, dto);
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
  @ApiOperation({
    summary: 'Apply as a driver (KYC details)',
    description:
      'Creates or updates the current user\'s pending application. Then upload KYC files to POST /app/driver-registrations/me/documents.',
  })
  @ApiBody({ type: AppDriverApplyDto })
  apply(@CurrentUser() user: { sub: string }, @Body() dto: AppDriverApplyDto) {
    return this.app.applyDriver(user.sub, dto);
  }

  @Get('driver-registrations/me')
  @ApiOperation({ summary: 'Get my driver application and uploaded documents' })
  myDriver(@CurrentUser() user: { sub: string }) {
    return this.app.myDriverRegistration(user.sub);
  }

  @Post('driver-registrations/me/documents')
  @ApiOperation({
    summary: 'Upload a KYC document for my driver application',
    description:
      'Apply first via POST /app/driver-registrations. Repeat once per kind: PROFILE_PHOTO, CITIZENSHIP_FRONT, CITIZENSHIP_BACK, LICENSE_PHOTO, VEHICLE_FRONT, VEHICLE_BACK, VEHICLE_SIDE, VEHICLE_RC, DOC_CITIZENSHIP, DOC_LICENSE, DOC_BLUEBOOK, DOC_INSURANCE, DOC_PHOTO, DOC_ADDRESS, DOC_PAN, DOC_FITNESS.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: AppDriverDocumentUploadDto })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadDriverDocument(
    @CurrentUser() user: { sub: string },
    @Body() dto: AppDriverDocumentUploadDto,
    @UploadedFile() file: { buffer: Buffer; originalname: string; mimetype: string },
  ) {
    return this.app.uploadDriverDocument(user.sub, dto.kind, file);
  }

  @Post('driver-registrations/me/documents/:kind')
  @ApiOperation({
    summary: 'Upload a KYC document (kind in URL)',
    description:
      'Type the kind in the path (e.g. CITIZENSHIP_FRONT), then choose a photo under Request body → file. Apply as a driver first.',
  })
  @ApiParam({
    name: 'kind',
    enum: DriverDocumentKind,
    example: DriverDocumentKind.CITIZENSHIP_FRONT,
    description: 'e.g. CITIZENSHIP_FRONT, CITIZENSHIP_BACK, LICENSE_PHOTO',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: AppDriverDocumentFileDto })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadDriverDocumentByKind(
    @CurrentUser() user: { sub: string },
    @Param('kind') kind: string,
    @UploadedFile() file: { buffer: Buffer; originalname: string; mimetype: string },
  ) {
    return this.app.uploadDriverDocument(user.sub, kind, file);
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
