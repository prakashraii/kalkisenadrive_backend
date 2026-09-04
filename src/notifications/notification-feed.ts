export const FEED_TYPES = ['DONATION', 'MEMBERSHIP', 'BOOK_PURCHASE', 'PUSH'] as const;

export type FeedType = (typeof FEED_TYPES)[number];

export type FeedRow = {
  id: string;
  type: FeedType;
  title: string;
  body: string;
  userName: string | null;
  amountCents: number | null;
  status: string;
  imageUrl: string | null;
  createdAt: Date;
};

const DONATION_LABEL: Record<string, string> = {
  DOCTOR: 'Doctor',
  DOWRY: 'Dowry',
  GENERAL: 'General',
};

export function isFeedType(value?: string): value is FeedType {
  return !!value && FEED_TYPES.includes(value.toUpperCase() as FeedType);
}

export function matchesSearch(row: FeedRow, search: string) {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return [row.title, row.body, row.userName, row.type]
    .filter(Boolean)
    .some((v) => String(v).toLowerCase().includes(q));
}

export function sortAndPage(rows: FeedRow[], page: number, limit: number) {
  const sorted = [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const skip = (page - 1) * limit;
  return { rows: sorted.slice(skip, skip + limit), total: sorted.length };
}

export function donationRow(d: {
  id: string;
  type: string;
  note: string | null;
  createdAt: Date;
  user: { name: string };
  payment: { amountCents: number; status: string };
}): FeedRow {
  const kind = DONATION_LABEL[d.type] ?? d.type;
  return {
    id: d.id,
    type: 'DONATION',
    title: `${kind} donation from ${d.user.name}`,
    body: d.note || `${kind} donation received`,
    userName: d.user.name,
    amountCents: d.payment.amountCents,
    status: d.payment.status,
    imageUrl: null,
    createdAt: d.createdAt,
  };
}

export function membershipRow(m: {
  id: string;
  status: string;
  createdAt: Date;
  user: { name: string };
  plan: { name: string };
  payment: { amountCents: number } | null;
}): FeedRow {
  return {
    id: m.id,
    type: 'MEMBERSHIP',
    title: `${m.user.name} joined ${m.plan.name}`,
    body: `${m.plan.name} membership`,
    userName: m.user.name,
    amountCents: m.payment?.amountCents ?? null,
    status: m.status,
    imageUrl: null,
    createdAt: m.createdAt,
  };
}

export function bookOrderRow(o: {
  id: string;
  publicId: string;
  status: string;
  createdAt: Date;
  user: { name: string };
  payment: { amountCents: number };
  items: { titleSnapshot: string; qty: number }[];
}): FeedRow {
  const first = o.items[0];
  const extra = o.items.length > 1 ? ` +${o.items.length - 1} more` : '';
  return {
    id: o.id,
    type: 'BOOK_PURCHASE',
    title: first ? `Book purchase — ${first.titleSnapshot}${extra}` : `Book purchase ${o.publicId}`,
    body: `${o.user.name} ordered ${o.items.reduce((n, i) => n + i.qty, 0) || 1} book(s)`,
    userName: o.user.name,
    amountCents: o.payment.amountCents,
    status: o.status,
    imageUrl: null,
    createdAt: o.createdAt,
  };
}

export function pushRow(c: {
  id: string;
  title: string;
  body: string;
  status: string;
  scheduledAt: Date | null;
  imageUrl: string | null;
  createdAt: Date;
}): FeedRow {
  return {
    id: c.id,
    type: 'PUSH',
    title: c.title,
    body: c.body,
    userName: null,
    amountCents: null,
    status: c.status === 'DRAFT' && c.scheduledAt ? 'SCHEDULED' : c.status,
    imageUrl: c.imageUrl,
    createdAt: c.createdAt,
  };
}
