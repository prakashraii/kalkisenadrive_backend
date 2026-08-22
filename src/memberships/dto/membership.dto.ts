import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PaymentMethod } from '@prisma/client';

export class UpsertPlanDto {
  @IsString()
  name: string;

  @IsString()
  code: string;

  @IsInt()
  @Min(0)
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
