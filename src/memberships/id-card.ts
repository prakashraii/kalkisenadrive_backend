import { Gender, MembershipStatus } from '@prisma/client';
import { membershipQrPayload } from './qr';

const HISTORY_LIMIT = 20;

const NATIONALITY: Record<string, string> = {
  NP: 'Nepali',
};

export type MembershipCardUser = {
  memberCode: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: Date | null;
  gender: Gender | null;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  countryCode: string;
};

export type MembershipCardRow = {
  qrToken: string | null;
  status: MembershipStatus;
  expiresAt: Date;
  user: MembershipCardUser;
};

function isoDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

function ageFromDob(dob: Date) {
  const today = new Date();
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const month = today.getUTCMonth() - dob.getUTCMonth();
  if (month < 0 || (month === 0 && today.getUTCDate() < dob.getUTCDate())) age -= 1;
  return age;
}

export function nationalityFromCountry(countryCode: string) {
  return NATIONALITY[countryCode.toUpperCase()] ?? countryCode;
}

export function displayStatus(status: MembershipStatus, expiresAt: Date, now = new Date()) {
  if (status === 'ACTIVE' && expiresAt <= now) return 'EXPIRED' as const;
  return status;
}

export function isMembershipValid(status: MembershipStatus, expiresAt: Date, now = new Date()) {
  return status === 'ACTIVE' && expiresAt > now;
}

export function toIdCard(
  membership: MembershipCardRow,
  history: { membershipId: string; scannedAt: string }[],
  now = new Date(),
) {
  const { user } = membership;
  const firstName = user.firstName?.trim() || user.name.trim().split(/\s+/)[0] || user.name;
  const lastName =
    user.lastName?.trim() ||
    user.name.trim().split(/\s+/).slice(1).join(' ') ||
    null;
  return {
    membershipId: user.memberCode,
    status: displayStatus(membership.status, membership.expiresAt, now),
    valid: isMembershipValid(membership.status, membership.expiresAt, now),
    expiryDate: isoDate(membership.expiresAt),
    qrPayload: membership.qrToken ? membershipQrPayload(membership.qrToken) : null,
    avatarUrl: user.avatarUrl,
    firstName,
    lastName,
    nationality: nationalityFromCountry(user.countryCode),
    countryCode: user.countryCode,
    email: user.email,
    phone: user.phone,
    dateOfBirth: user.dateOfBirth ? isoDate(user.dateOfBirth) : null,
    gender: user.gender,
    age: user.dateOfBirth ? ageFromDob(user.dateOfBirth) : null,
    history,
  };
}

export function toScanHistory(
  rows: { createdAt: Date; membership: { user: { memberCode: string } } }[],
) {
  return rows.map((row) => ({
    membershipId: row.membership.user.memberCode,
    scannedAt: row.createdAt.toISOString(),
  }));
}

export { HISTORY_LIMIT };
