import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { OtpPurpose } from '@prisma/client';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

type MailOtpPurpose = typeof OtpPurpose.EMAIL_VERIFY | typeof OtpPurpose.PASSWORD_RESET;

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private readonly enabled = process.env.MAIL_ENABLED?.trim() === 'true';

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.warn(
        'Mail disabled (MAIL_ENABLED != true). OTPs will be logged to the server console.',
      );
      return;
    }

    const host = process.env.MAIL_HOST;
    const user = process.env.MAIL_USER;
    const pass = process.env.MAIL_PASSWORD;

    if (!host || !user || !pass) {
      throw new Error(
        'MAIL_ENABLED is true but MAIL_HOST, MAIL_USER, or MAIL_PASSWORD is missing',
      );
    }

    this.transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.MAIL_PORT ?? 587),
      secure: process.env.MAIL_SECURE === 'true',
      auth: { user, pass },
    });

    await this.transporter.verify();
    this.logger.log(`SMTP ready (${host})`);
  }

  async sendOtp(
    to: string,
    code: string,
    purpose: MailOtpPurpose,
    expiresInSeconds: number,
  ): Promise<void> {
    const minutes = Math.floor(expiresInSeconds / 60);
    const isVerify = purpose === OtpPurpose.EMAIL_VERIFY;
    const subject = isVerify
      ? 'Your Kalki Sena Drive email verification code'
      : 'Your Kalki Sena Drive password reset code';
    const label = isVerify ? 'email verification' : 'password reset';
    const text = `Your ${label} code is ${code}. It expires in ${minutes} minutes. If you did not request this, you can ignore this email.`;
    const html = `
      <p>Your ${label} code is <strong>${code}</strong>.</p>
      <p>It expires in ${minutes} minutes.</p>
      <p>If you did not request this, you can ignore this email.</p>
    `.trim();

    if (!this.enabled) {
      this.logger.log(`[dev] ${purpose} OTP for ${to}: ${code}`);
      return;
    }

    await this.transporter!.sendMail({
      from: this.mailFrom(),
      to,
      subject,
      text,
      html,
    });
  }

  private mailFrom(): string {
    const host = process.env.MAIL_HOST ?? '';
    const user = process.env.MAIL_USER;
    if (host === 'smtp.gmail.com' && user) {
      return user;
    }
    return process.env.MAIL_FROM ?? user ?? '';
  }
}
