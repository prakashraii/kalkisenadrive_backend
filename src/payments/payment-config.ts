import { ConfigService } from '@nestjs/config';

const ESEWA_UAT_SECRET = '8gBm/:&EnhH.1/q';
const ESEWA_UAT_CODE = 'EPAYTEST';

export function isLivePayments(config: ConfigService) {
  return (config.get<string>('PAYMENTS_MODE') ?? 'uat').toLowerCase() === 'live';
}

export function appPublicUrl(config: ConfigService) {
  return (config.get<string>('APP_PUBLIC_URL') ?? 'http://localhost:3011').replace(/\/$/, '');
}

export function paymentReturnDeepLink(config: ConfigService, paymentId: string, status: string) {
  const scheme = config.get<string>('APP_PAYMENT_RETURN_SCHEME') ?? 'kalki://payments';
  const sep = scheme.includes('?') ? '&' : '?';
  return `${scheme}${sep}id=${encodeURIComponent(paymentId)}&status=${encodeURIComponent(status)}`;
}

export function esewaConfig(config: ConfigService) {
  const live = isLivePayments(config);
  const productCode = config.get<string>('ESEWA_PRODUCT_CODE') || (live ? '' : ESEWA_UAT_CODE);
  const secretKey = config.get<string>('ESEWA_SECRET_KEY') || (live ? '' : ESEWA_UAT_SECRET);
  const formUrl =
    config.get<string>('ESEWA_FORM_URL') ||
    (live
      ? 'https://epay.esewa.com.np/api/epay/main/v2/form'
      : 'https://rc-epay.esewa.com.np/api/epay/main/v2/form');
  const statusUrl =
    config.get<string>('ESEWA_STATUS_URL') ||
    (live
      ? 'https://epay.esewa.com.np/api/epay/transaction/status/'
      : 'https://rc-epay.esewa.com.np/api/epay/transaction/status/');
  return {
    live,
    enabled: Boolean(productCode && secretKey),
    productCode,
    secretKey,
    formUrl,
    statusUrl,
    successUrl: `${appPublicUrl(config)}/api/v1/app/payments/esewa/return`,
    failureUrl: `${appPublicUrl(config)}/api/v1/app/payments/esewa/return`,
  };
}

export function khaltiConfig(config: ConfigService) {
  const live = isLivePayments(config);
  const secretKey = config.get<string>('KHALTI_SECRET_KEY') ?? '';
  const initiateUrl =
    config.get<string>('KHALTI_INITIATE_URL') ||
    (live
      ? 'https://khalti.com/api/v2/epayment/initiate/'
      : 'https://dev.khalti.com/api/v2/epayment/initiate/');
  const lookupUrl =
    config.get<string>('KHALTI_LOOKUP_URL') ||
    (live
      ? 'https://khalti.com/api/v2/epayment/lookup/'
      : 'https://dev.khalti.com/api/v2/epayment/lookup/');
  const websiteUrl = config.get<string>('KHALTI_WEBSITE_URL') || appPublicUrl(config);
  return {
    live,
    enabled: Boolean(secretKey),
    secretKey,
    initiateUrl,
    lookupUrl,
    websiteUrl,
    returnUrl: `${appPublicUrl(config)}/api/v1/app/payments/khalti/return`,
  };
}

export function rupeesFromCents(amountCents: number) {
  const rupees = amountCents / 100;
  return Number.isInteger(rupees) ? String(rupees) : rupees.toFixed(2);
}
