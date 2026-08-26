import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn } from 'class-validator';
import { OtpPurpose } from '@prisma/client';

export const RESENDABLE_PURPOSES = [OtpPurpose.EMAIL_VERIFY, OtpPurpose.PASSWORD_RESET] as const;

export class ResendOtpDto {
  @ApiProperty({ example: 'ram@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ enum: RESENDABLE_PURPOSES, example: 'EMAIL_VERIFY' })
  @IsIn(RESENDABLE_PURPOSES)
  purpose: (typeof RESENDABLE_PURPOSES)[number];
}
