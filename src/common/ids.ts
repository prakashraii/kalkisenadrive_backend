export function padId(prefix: string, n: number, width = 4) {
  return `${prefix}${String(n).padStart(width, '0')}`;
}

export function dateRange(from?: string, to?: string) {
  if (!from && !to) return undefined;
  const createdAt: { gte?: Date; lte?: Date } = {};
  if (from) createdAt.gte = new Date(from);
  if (to) {
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);
    createdAt.lte = end;
  }
  return createdAt;
}
