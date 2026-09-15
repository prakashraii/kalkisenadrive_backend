import { randomUUID } from 'crypto';

export const MEMBERSHIP_QR_PREFIX = 'ksd:member:';

export function newMembershipQrToken() {
  return randomUUID();
}

export function membershipQrPayload(token: string) {
  return `${MEMBERSHIP_QR_PREFIX}${token}`;
}

export function parseMembershipQrPayload(raw: string) {
  const value = raw.trim();
  if (value.startsWith(MEMBERSHIP_QR_PREFIX)) return value.slice(MEMBERSHIP_QR_PREFIX.length);
  return value;
}
