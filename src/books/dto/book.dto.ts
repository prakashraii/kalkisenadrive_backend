import { BookOfferKind, BookRegion, BookStatus, BookType, PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';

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

export class BookReviewDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  reviewerName!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  comment?: string;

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
  priceCents!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsString()
  authorPhotoUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  rating?: number;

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

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BookReviewDto)
  reviews?: BookReviewDto[];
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
