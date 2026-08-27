import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { khaltiConfig } from './payment-config';

type KhaltiInitiateResponse = {
  pidx: string;
  payment_url: string;
  expires_at?: string;
  expires_in?: number;
};

type KhaltiLookupResponse = {
  pidx: string;
  total_amount: number;
  status: string;
  transaction_id: string | null;
  fee?: number;
  refunded?: boolean;
};

@Injectable()
export class KhaltiGateway {
  constructor(private readonly config: ConfigService) {}

  isEnabled() {
    return khaltiConfig(this.config).enabled;
  }

  async initiate(input: {
    publicId: string;
    amountCents: number;
    purpose: string;
    customer: { name: string; email?: string | null; phone?: string | null };
  }) {
    const cfg = khaltiConfig(this.config);
    if (!cfg.enabled) throw new ServiceUnavailableException('Khalti is not configured');
    const res = await fetch(cfg.initiateUrl, {
      method: 'POST',
      headers: {
        Authorization: `Key ${cfg.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        return_url: cfg.returnUrl,
        website_url: cfg.websiteUrl,
        amount: input.amountCents,
        purchase_order_id: input.publicId,
        purchase_order_name: input.purpose,
        customer_info: {
          name: input.customer.name,
          email: input.customer.email || undefined,
          phone: input.customer.phone || undefined,
        },
      }),
    });
    const body = (await res.json().catch(() => ({}))) as KhaltiInitiateResponse & { detail?: string };
    if (!res.ok || !body.pidx || !body.payment_url) {
      throw new ServiceUnavailableException(body.detail || 'Khalti initiate failed');
    }
    return body;
  }

  async lookup(pidx: string) {
    const cfg = khaltiConfig(this.config);
    if (!cfg.enabled) throw new ServiceUnavailableException('Khalti is not configured');
    const res = await fetch(cfg.lookupUrl, {
      method: 'POST',
      headers: {
        Authorization: `Key ${cfg.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pidx }),
    });
    const body = (await res.json().catch(() => ({}))) as KhaltiLookupResponse & { detail?: string };
    if (!res.ok && res.status !== 400) {
      throw new ServiceUnavailableException(body.detail || 'Khalti lookup failed');
    }
    return body;
  }
}
