import { IsEmail, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'admin@kalki.local' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'KalkiAdmin@123' })
  @IsString()
  @MinLength(8)
  password: string;
}
