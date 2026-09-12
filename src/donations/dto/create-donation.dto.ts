import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { DonationType, PaymentMethod } from '@prisma/client';
import { PG_INT_MAX } from '../../common/validation';

export class CreateDonationDto {
  @IsString()
  userId: string;

  @IsEnum(DonationType)
  type: DonationType;

  @IsInt()
  @Min(1)
  @Max(PG_INT_MAX, { message: 'Amount is too large' })
  amountCents: number;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @IsOptional()
  @IsString()
  note?: string;
}
