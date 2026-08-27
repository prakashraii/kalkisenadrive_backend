import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { BookRegion, DonationType, PaymentMethod } from '@prisma/client';

export class AppDonateDto {
  @IsEnum(DonationType)
  type: DonationType;

  @IsInt()
  @Min(1)
  amountCents: number;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @IsOptional()
  @IsString()
  note?: string;
}

export class AppMembershipDto {
  @IsString()
  planId: string;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;
}

export class AppBookOrderDto {
  @IsString()
  bookId: string;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  qty: number;

  @IsEnum(BookRegion)
  region: BookRegion;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @IsOptional()
  @IsString()
  city?: string;
}

export class AppDriverApplyDto {
  @IsString()
  name: string;

  @IsString()
  licenseNumber: string;

  @IsString()
  vehicleType: string;

  @IsString()
  vehicleNumber: string;

  @IsOptional()
  @IsString()
  city?: string;
}

export class WalletTopupDto {
  @IsInt()
  @Min(1)
  amountCents: number;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;
}
