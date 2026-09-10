import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { BookRegion, DonationType, DriverDocumentKind, PaymentMethod } from '@prisma/client';
import { NEPAL_VEHICLE_NUMBER_MESSAGE, NEPAL_VEHICLE_NUMBER_REGEX } from '../../common/validation';

export class AppDonateDto {
  @ApiProperty({ enum: DonationType, example: DonationType.DOCTOR })
  @IsEnum(DonationType)
  type: DonationType;

  @ApiProperty({ example: 150000, description: 'Amount in paisa. NPR 1500 = 150000. Gateway minimum 1000.' })
  @IsInt()
  @Min(1)
  amountCents: number;

  @ApiProperty({ enum: PaymentMethod, example: PaymentMethod.KHALTI })
  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @ApiPropertyOptional({ example: 'For the doctors fund' })
  @IsOptional()
  @IsString()
  note?: string;
}

export class AppMembershipDto {
  @ApiProperty({ example: 'cmt9x6b5p0000ijh2xq38b0b1' })
  @IsString()
  planId: string;

  @ApiProperty({ enum: PaymentMethod, example: PaymentMethod.ESEWA })
  @IsEnum(PaymentMethod)
  method: PaymentMethod;
}

export class AppBookOrderDto {
  @ApiProperty({ example: 'cmt9x6b5p0000ijh2xq38b0b1' })
  @IsString()
  bookId: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  qty: number;

  @ApiProperty({ enum: BookRegion, example: BookRegion.INSIDE_VALLEY })
  @IsEnum(BookRegion)
  region: BookRegion;

  @ApiProperty({ enum: PaymentMethod, example: PaymentMethod.KHALTI })
  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @ApiPropertyOptional({ example: 'Kathmandu' })
  @IsOptional()
  @IsString()
  city?: string;
}

export class AppRateBookDto {
  @ApiProperty({ example: 5, minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiPropertyOptional({ example: 'A powerful read.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}

export class AppDriverApplyDto {
  @ApiProperty({ example: 'Ram Bahadur' })
  @IsString()
  @MaxLength(80)
  name: string;

  @ApiPropertyOptional({
    example: '9840000000',
    description: 'Required if the profile has no phone. 10-digit Nepal number.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9]{10}$/)
  phone?: string;

  @ApiProperty({ example: 'NP-12345' })
  @IsString()
  licenseNumber: string;

  @ApiProperty({ example: 'Bike' })
  @IsString()
  vehicleType: string;

  @ApiProperty({ example: 'BA 10 PA 1234' })
  @IsString()
  @Matches(NEPAL_VEHICLE_NUMBER_REGEX, { message: NEPAL_VEHICLE_NUMBER_MESSAGE })
  vehicleNumber: string;

  @ApiPropertyOptional({ example: 'Pulsar 150' })
  @IsOptional()
  @IsString()
  vehicleModel?: string;

  @ApiPropertyOptional({ example: 'Black' })
  @IsOptional()
  @IsString()
  vehicleColor?: string;

  @ApiPropertyOptional({ example: '2022' })
  @IsOptional()
  @IsString()
  vehicleYear?: string;

  @ApiPropertyOptional({ example: 'INS-998877' })
  @IsOptional()
  @IsString()
  insuranceNumber?: string;

  @ApiPropertyOptional({ example: 'Kathmandu' })
  @IsOptional()
  @IsString()
  city?: string;
}

export class AppDriverDocumentUploadDto {
  @ApiProperty({
    enum: DriverDocumentKind,
    example: DriverDocumentKind.CITIZENSHIP_FRONT,
    description:
      'PROFILE_PHOTO, CITIZENSHIP_FRONT, CITIZENSHIP_BACK, LICENSE_PHOTO, VEHICLE_FRONT, VEHICLE_BACK, VEHICLE_SIDE, VEHICLE_RC, DOC_CITIZENSHIP, DOC_LICENSE, DOC_BLUEBOOK, DOC_INSURANCE, DOC_PHOTO, DOC_ADDRESS, DOC_PAN, DOC_FITNESS',
  })
  @IsEnum(DriverDocumentKind)
  kind: DriverDocumentKind;

  @ApiProperty({ type: 'string', format: 'binary', description: 'Image or PDF, max 10MB' })
  file: unknown;
}

export class AppDriverDocumentFileDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'JPG, PNG, WebP, GIF or PDF, max 10MB',
  })
  file: unknown;
}

export class WalletTopupDto {
  @ApiProperty({ example: 50000, description: 'Amount in paisa. NPR 500 = 50000.' })
  @IsInt()
  @Min(1)
  amountCents: number;

  @ApiProperty({ enum: PaymentMethod, example: PaymentMethod.ESEWA })
  @IsEnum(PaymentMethod)
  method: PaymentMethod;
}
