import { ApiPropertyOptional } from '@nestjs/swagger';
import { Gender } from '@prisma/client';
import { IsDateString, IsEmail, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateAppProfileDto {
  @ApiPropertyOptional({ example: 'Ram Bahadur' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ example: 'Ram' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Bahadur' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  lastName?: string;

  @ApiPropertyOptional({ example: '1977-08-09' })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional({ enum: Gender, example: Gender.MALE })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiPropertyOptional({ example: 'ram@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: 'Kathmandu' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 'NP' })
  @IsOptional()
  @IsString()
  @MaxLength(2)
  countryCode?: string;
}
