import { IsEnum, IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { BookRegion, BookStatus, PaymentMethod } from '@prisma/client';

export class UpsertBookDto {
  @IsString()
  title: string;

  @IsString()
  author: string;

  @IsInt()
  @Min(0)
  priceCents: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsString()
  coverUrl?: string;

  @IsOptional()
  @IsEnum(BookStatus)
  status?: BookStatus;
}

export class CreateBookOrderDto {
  @IsString()
  userId: string;

  @IsString()
  bookId: string;

  @IsInt()
  @Min(1)
  qty: number;

  @IsEnum(BookRegion)
  region: BookRegion;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  countryCode?: string;
}

export class UpdateBookOrderDto {
  @IsIn(['PENDING', 'APPROVED', 'SHIPPED', 'DELIVERED', 'CANCELLED'])
  status: 'PENDING' | 'APPROVED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
}
