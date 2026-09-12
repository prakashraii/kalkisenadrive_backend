import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PaymentMethod } from '@prisma/client';
import { PG_INT_MAX } from '../../common/validation';

export class UpsertPlanDto {
  @IsString()
  name: string;

  @IsString()
  code: string;

  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX, { message: 'Price is too large' })
  priceCents: number;

  @IsInt()
  @Min(1)
  durationMonths: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateMembershipDto {
  @IsString()
  userId: string;

  @IsString()
  planId: string;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;
}
