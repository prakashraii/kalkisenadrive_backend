import { IsEmail, IsEnum, IsOptional, IsString } from 'class-validator';
import { DriverRegStatus } from '@prisma/client';

export class UpsertDriverDto {
  @IsOptional()
  @IsString()
  userId?: string;

  @IsString()
  name: string;

  @IsString()
  phone: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  licenseNumber: string;

  @IsString()
  vehicleType: string;

  @IsString()
  vehicleNumber: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  countryCode?: string;

  @IsOptional()
  @IsEnum(DriverRegStatus)
  status?: DriverRegStatus;
}
