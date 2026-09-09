import { IsEnum, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { DevicePlatform, OtpPurpose } from '@prisma/client';

export class RequestOtpDto {
  @ApiProperty({ example: '9840000000' })
  @IsString()
  @Matches(/^[0-9]{10}$/)
  phone: string;

  @IsOptional()
  @IsEnum(OtpPurpose)
  purpose?: OtpPurpose;
}

export class VerifyOtpDto {
  @IsString()
  @Matches(/^[0-9]{10}$/)
  phone: string;

  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsEnum(OtpPurpose)
  purpose?: OtpPurpose;
}

export class DeviceTokenDto {
  @IsEnum(DevicePlatform)
  platform: DevicePlatform;

  @IsString()
  fcmToken: string;
}
