import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PushAudience } from '@prisma/client';

export class UpsertPushDto {
  @IsString()
  title: string;

  @IsString()
  body: string;

  @IsOptional()
  @IsEnum(PushAudience)
  audience?: PushAudience;
}
