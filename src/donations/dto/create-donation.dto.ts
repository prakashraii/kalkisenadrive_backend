import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { DonationType, PaymentMethod } from '@prisma/client';

export class CreateDonationDto {
  @IsString()
  userId: string;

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
