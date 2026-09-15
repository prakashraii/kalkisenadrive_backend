import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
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

export class ScanMembershipDto {
  @ApiProperty({ example: 'ksd:member:3f1c0e1a-8b2d-4c9f-9a11-2c0d8e7f6a55' })
  @IsString()
  @IsNotEmpty()
  qrPayload: string;
}
