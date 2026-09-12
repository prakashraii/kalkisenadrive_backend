import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Min } from 'class-validator';
import { PaymentMethod, PaymentPurpose, PaymentStatus } from '@prisma/client';
import { ACCOUNT_NUMBER_MESSAGE, ACCOUNT_NUMBER_REGEX } from '../../common/validation';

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
  @IsNotEmpty({ message: 'Bank name is required' })
  bankName: string;

  @IsString()
  @IsNotEmpty({ message: 'Account name is required' })
  accountName: string;

  @IsString()
  @Matches(ACCOUNT_NUMBER_REGEX, { message: ACCOUNT_NUMBER_MESSAGE })
  accountNumberMasked: string;

  @IsString()
  @IsNotEmpty({ message: 'Branch is required' })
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
