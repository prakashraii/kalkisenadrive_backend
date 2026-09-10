import { IsEmail, IsEnum, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { DriverRegStatus } from '@prisma/client';
import { NEPAL_VEHICLE_NUMBER_MESSAGE, NEPAL_VEHICLE_NUMBER_REGEX } from '../../common/validation';

export class UpsertDriverDto {
  @IsOptional()
  @IsString()
  userId?: string;

  @IsString()
  @MaxLength(80)
  name: string;

  @IsString()
  @Matches(/^[0-9]{10}$/)
  phone: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  memberCode?: string;

  @IsString()
  licenseNumber: string;

  @IsString()
  vehicleType: string;

  @IsString()
  @Matches(NEPAL_VEHICLE_NUMBER_REGEX, { message: NEPAL_VEHICLE_NUMBER_MESSAGE })
  vehicleNumber: string;

  @IsOptional()
  @IsString()
  vehicleModel?: string;

  @IsOptional()
  @IsString()
  vehicleColor?: string;

  @IsOptional()
  @IsString()
  vehicleYear?: string;

  @IsOptional()
  @IsString()
  insuranceNumber?: string;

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
