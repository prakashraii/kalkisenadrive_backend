import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PushAudience } from '@prisma/client';

export class UpsertPushDto {
  @ApiProperty({ example: 'Emergency drill tonight' })
  @IsString()
  @IsNotEmpty({ message: 'Title is required' })
  title: string;

  @ApiProperty({ example: 'Please stay alert and keep your phone nearby.' })
  @IsString()
  @IsNotEmpty({ message: 'Message is required' })
  body: string;

  @ApiPropertyOptional({ enum: PushAudience, example: PushAudience.ALL })
  @IsOptional()
  @IsEnum(PushAudience)
  audience?: PushAudience;

  @ApiPropertyOptional({ example: 'en' })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional({ example: 'video' })
  @IsOptional()
  @IsString()
  linkType?: string;

  @ApiPropertyOptional({ example: 'cmt9x6b5p0000ijh2xq38b0b1' })
  @IsOptional()
  @IsString()
  linkTarget?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/push.png' })
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional({ example: '2026-08-28T18:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiPropertyOptional({ type: 'string', format: 'binary', description: 'Optional campaign image' })
  @IsOptional()
  image?: unknown;
}
