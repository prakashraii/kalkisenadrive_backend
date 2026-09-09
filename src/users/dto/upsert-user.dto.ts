import { IsEmail, IsEnum, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { AccountStatus } from '@prisma/client';

export class UpsertUserDto {
  @IsString()
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  @Matches(/^[0-9]{10}$/)
  phone: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2)
  countryCode?: string;

  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;
}
