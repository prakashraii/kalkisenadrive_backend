import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsString, Length, Matches } from 'class-validator';
import { RESENDABLE_PURPOSES } from './resend-otp.dto';

export class VerifyEmailOtpDto {
  @ApiProperty({ example: 'ram@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: 'code must be a 6-digit number' })
  code: string;

  @ApiProperty({ enum: RESENDABLE_PURPOSES, example: 'EMAIL_VERIFY' })
  @IsIn(RESENDABLE_PURPOSES)
  purpose: (typeof RESENDABLE_PURPOSES)[number];
}

