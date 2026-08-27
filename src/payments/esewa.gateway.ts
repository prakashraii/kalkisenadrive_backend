import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { esewaConfig, rupeesFromCents } from './payment-config';

type EsewaCallback = {
  status?: string;
  signature?: string;
  transaction_code?: string;
  total_amount?: string | number;
  transaction_uuid?: string;
  product_code?: string;
  signed_field_names?: string;
  [key: string]: string | number | undefined;
};

@Injectable()
export class EsewaGateway {
  constructor(private readonly config: ConfigService) {}

  isEnabled() {
    return esewaConfig(this.config).enabled;
  }

  buildForm(payment: { publicId: string; amountCents: number }) {
    const cfg = esewaConfig(this.config);
    if (!cfg.enabled) throw new ServiceUnavailableException('eSewa is not configured');
    const total = rupeesFromCents(payment.amountCents);
    const signedFieldNames = 'total_amount,transaction_uuid,product_code';
    const message = `total_amount=${total},transaction_uuid=${payment.publicId},product_code=${cfg.productCode}`;
    const fields = {
      amount: total,
      tax_amount: '0',
      total_amount: total,
      transaction_uuid: payment.publicId,
      product_code: cfg.productCode,
      product_service_charge: '0',
      product_delivery_charge: '0',
      success_url: cfg.successUrl,
      failure_url: cfg.failureUrl,
      signed_field_names: signedFieldNames,
      signature: this.sign(message, cfg.secretKey),
    };
    return { formUrl: cfg.formUrl, formFields: fields };
  }

  decodeCallback(data: string): EsewaCallback {
    try {
      const json = Buffer.from(data, 'base64').toString('utf8');
      return JSON.parse(json) as EsewaCallback;
    } catch {
      throw new BadRequestException('Invalid eSewa callback');
    }
  }

  verifyCallback(payload: EsewaCallback) {
    const cfg = esewaConfig(this.config);
    const names = (payload.signed_field_names || 'transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names')
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean);
    const message = names.map((name) => `${name}=${payload[name] ?? ''}`).join(',');
    const expected = this.sign(message, cfg.secretKey);
    if (!payload.signature || expected !== payload.signature) {
      throw new BadRequestException('Invalid eSewa signature');
    }
    return payload;
  }

  async status(transactionUuid: string, amountCents: number) {
    const cfg = esewaConfig(this.config);
    const total = rupeesFromCents(amountCents);
    const url = new URL(cfg.statusUrl);
    url.searchParams.set('product_code', cfg.productCode);
    url.searchParams.set('total_amount', total);
    url.searchParams.set('transaction_uuid', transactionUuid);
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) {
      throw new ServiceUnavailableException('eSewa status check failed');
    }
    return (await res.json()) as { status?: string; refId?: string | null };
  }

  private sign(message: string, secret: string) {
    return createHmac('sha256', secret).update(message).digest('base64');
  }
}
