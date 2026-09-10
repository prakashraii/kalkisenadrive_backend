import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';
import { PaymentMethod, PaymentPurpose, PaymentStatus } from '@prisma/client';

export class PaymentQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit = 10;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  @IsOptional()
  @IsEnum(PaymentPurpose)
  purpose?: PaymentPurpose;

  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;

  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;
}

export class UpsertBankAccountDto {
  @IsString()
  bankName: string;

  @IsString()
  accountName: string;

  @IsString()
  @Matches(/^[0-9]{10,16}$/, { message: 'Account number must be 10-16 digits' })
  accountNumberMasked: string;

  @IsString()
  branch: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  qrUrl?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpsertWalletAccountDto {
  @IsString()
  name: string;

  @IsString()
  details: string;

  @IsOptional()
  @IsString()
  qrUrl?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
