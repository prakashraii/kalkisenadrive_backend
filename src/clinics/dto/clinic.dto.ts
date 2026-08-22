import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ClinicStatus, EnrollmentStatus } from '@prisma/client';

export class UpsertClinicDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  city: string;

  @IsOptional()
  @IsString()
  countryCode?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  mapUrl?: string;

  @IsOptional()
  @IsEnum(ClinicStatus)
  status?: ClinicStatus;
}

export class EnrollMemberDto {
  @IsString()
  userId: string;

  @IsOptional()
  @IsEnum(EnrollmentStatus)
  status?: EnrollmentStatus;
}
