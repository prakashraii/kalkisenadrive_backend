import { BookOfferKind, BookRegion, BookStatus, BookType, PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { PG_INT_MAX } from '../../common/validation';

export class BookChapterDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsInt()
  @Min(1)
  chapterNo!: number;

  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  contentUrl?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class UpsertBookDto {
  @IsString()
  title!: string;

  @IsString()
  author!: string;

  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX, { message: 'Price is too large' })
  priceCents!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PG_INT_MAX, { message: 'Stock is too large' })
  stock?: number;

  @IsOptional()
  @IsString()
  authorPhotoUrl?: string;

  @IsOptional()
  @IsString()
  coverUrl?: string;

  @IsOptional()
  @IsEnum(BookType)
  type?: BookType;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  shortDetails?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsEnum(BookStatus)
  status?: BookStatus;

  @IsOptional()
  @IsEnum(BookOfferKind)
  offerKind?: BookOfferKind;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BookChapterDto)
  chapters?: BookChapterDto[];
}

export class CreateBookOrderDto {
  @IsString()
  userId!: string;

  @IsString()
  bookId!: string;

  @IsInt()
  @Min(1)
  qty!: number;

  @IsEnum(BookRegion)
  region!: BookRegion;

  @IsEnum(PaymentMethod)
  method!: PaymentMethod;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  countryCode?: string;
}

export class UpdateBookOrderDto {
  @IsIn(['PENDING', 'APPROVED', 'SHIPPED', 'DELIVERED', 'CANCELLED'])
  status!: 'PENDING' | 'APPROVED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
}
