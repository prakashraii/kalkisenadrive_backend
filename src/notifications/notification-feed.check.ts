import assert from 'node:assert/strict';
import { donationRow, matchesSearch, sortAndPage } from './notification-feed';

const older = new Date('2026-01-01T00:00:00.000Z');
const newer = new Date('2026-08-01T00:00:00.000Z');

const donation = donationRow({
  id: 'd1',
  type: 'DOCTOR',
  note: null,
  createdAt: older,
  user: { name: 'Ram' },
  payment: { amountCents: 500000, status: 'APPROVED' },
});
assert.equal(donation.title, 'Doctor donation from Ram');
assert.equal(donation.amountCents, 500000);

const push = {
  id: 'p1',
  type: 'PUSH' as const,
  title: 'Drill tonight',
  body: 'Stay alert',
  userName: null,
  amountCents: null,
  status: 'SENT',
  imageUrl: null,
  createdAt: newer,
};

assert.equal(matchesSearch(donation, 'ram'), true);
assert.equal(matchesSearch(push, 'drill'), true);
assert.equal(matchesSearch(push, 'ram'), false);

const page = sortAndPage([donation, push], 1, 1);
assert.equal(page.total, 2);
assert.equal(page.rows[0].id, 'p1');

console.log('notification-feed check ok');
