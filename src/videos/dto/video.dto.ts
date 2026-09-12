import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, Min, ValidateIf } from 'class-validator';

function toBoolean(value: unknown) {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === '1' || value === 1) return true;
  if (value === 'false' || value === '0' || value === 0) return false;
  return value;
}

function toInt(value: unknown) {
  if (value === '' || value === null || value === undefined) return undefined;
  const n = Number(value);
  return Number.isNaN(n) ? value : n;
}

export class UpsertVideoDto {
  @IsString()
  @IsNotEmpty({ message: 'Title is required' })
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @IsNotEmpty({ message: 'Video URL is required' })
  @ValidateIf((_, value) => typeof value === 'string' && !value.includes('/uploads/'))
  @IsUrl({ require_protocol: true }, { message: 'Enter a valid video URL' })
  sourceUrl: string;

  @IsOptional()
  @IsString()
  thumbnailUrl?: string;

  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) => toBoolean(value))
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @Transform(({ value }) => toInt(value))
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) => toBoolean(value))
  @IsBoolean()
  isFeatured?: boolean;
}

export class UpdateVideoDto extends PartialType(UpsertVideoDto) {}

export class UploadVideoDto {
  @IsString()
  @IsNotEmpty({ message: 'Title is required' })
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  thumbnailUrl?: string;

  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) => toBoolean(value))
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @Transform(({ value }) => toInt(value))
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) => toBoolean(value))
  @IsBoolean()
  isFeatured?: boolean;
}
