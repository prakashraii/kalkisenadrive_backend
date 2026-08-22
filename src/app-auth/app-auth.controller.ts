import { Body, Controller, Get, Patch, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import { UserAuth } from '../common/decorators/auth.decorators';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AppAuthService } from './app-auth.service';
import { DeviceTokenDto, RequestOtpDto, VerifyOtpDto } from './dto/otp.dto';

class UpdateAppProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2)
  countryCode?: string;
}

@ApiTags('app-auth')
@Controller('app/auth')
export class AppAuthController {
  constructor(private readonly auth: AppAuthService) {}

  @Post('otp/request')
  request(@Body() dto: RequestOtpDto) {
    return this.auth.requestOtp(dto);
  }

  @Post('otp/verify')
  verify(@Body() dto: VerifyOtpDto) {
    return this.auth.verifyOtp(dto);
  }

  @Post('refresh')
  refresh(@Req() req: Request, @Body() body: { refreshToken?: string }) {
    return this.auth.refresh(body.refreshToken ?? req.headers.authorization?.replace('Bearer ', ''));
  }

  @UserAuth()
  @Get('me')
  me(@CurrentUser() user: { sub: string }) {
    return this.auth.me(user.sub);
  }

  @UserAuth()
  @Patch('profile')
  update(@CurrentUser() user: { sub: string }, @Body() dto: UpdateAppProfileDto) {
    return this.auth.updateProfile(user.sub, dto);
  }

  @UserAuth()
  @Post('device-token')
  device(@CurrentUser() user: { sub: string }, @Body() dto: DeviceTokenDto) {
    return this.auth.registerDevice(user.sub, dto);
  }
}
