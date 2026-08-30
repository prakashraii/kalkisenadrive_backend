import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class UploadImageDto {
  @ApiPropertyOptional({ example: 'books', description: 'Optional storage folder' })
  @IsOptional()
  @IsString()
  folder?: string;

  @ApiProperty({ type: 'string', format: 'binary', description: 'Image file' })
  file: unknown;
}
