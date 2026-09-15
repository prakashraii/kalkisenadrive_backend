export function splitName(fullName: string): { firstName: string; lastName: string | null } {
  const trimmed = fullName.trim();
  const i = trimmed.indexOf(' ');
  if (i < 0) return { firstName: trimmed, lastName: null };
  return { firstName: trimmed.slice(0, i), lastName: trimmed.slice(i + 1).trim() || null };
}

export function joinName(
  firstName?: string | null,
  lastName?: string | null,
  fallback = '',
): string {
  const joined = [firstName?.trim(), lastName?.trim()].filter(Boolean).join(' ').trim();
  return joined || fallback;
}

export function nameFields(fullName: string) {
  const name = fullName.trim();
  const { firstName, lastName } = splitName(name);
  return { name, firstName: firstName || null, lastName };
}
