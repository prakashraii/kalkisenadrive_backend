import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { DoctorAuth } from '../common/decorators/auth.decorators';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ScanMembershipDto } from '../memberships/dto/membership.dto';
import { MembershipsService } from '../memberships/memberships.service';
import { DoctorLoginDto } from './dto/doctor.dto';
import { DoctorsService } from './doctors.service';

@ApiTags('app-doctors')
@Controller('app/doctors')
export class AppDoctorsController {
  constructor(
    private readonly doctors: DoctorsService,
    private readonly memberships: MembershipsService,
  ) {}

  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Doctor login for the clinic QR scanner' })
  @ApiBody({ type: DoctorLoginDto })
  login(@Body() dto: DoctorLoginDto) {
    return this.doctors.login(dto);
  }

  @Post('auth/refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Req() req: Request, @Body() body: { refreshToken?: string }) {
    return this.doctors.refresh(body.refreshToken ?? req.headers.authorization?.replace('Bearer ', ''));
  }

  @DoctorAuth()
  @Get('me')
  @ApiOperation({ summary: 'Current doctor and clinic for the scanner header' })
  me(@CurrentUser() user: { sub: string }) {
    return this.doctors.me(user.sub);
  }

  @DoctorAuth()
  @Post('scan')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Scan a member QR and return ID-card details' })
  @ApiBody({ type: ScanMembershipDto })
  scan(@CurrentUser() user: { sub: string }, @Body() dto: ScanMembershipDto) {
    return this.memberships.scan(user.sub, dto.qrPayload);
  }
}
