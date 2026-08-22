import { IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { PushAudience } from '@prisma/client';

export class UpsertPushDto {
  @IsString()
  title: string;

  @IsString()
  body: string;

  @IsOptional()
  @IsEnum(PushAudience)
  audience?: PushAudience;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsString()
  linkType?: string;

  @IsOptional()
  @IsString()
  linkTarget?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}
