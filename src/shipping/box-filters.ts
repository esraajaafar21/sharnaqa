// "1042", "#1042", "SH-1042" or "#SH-1042" -> 1042. Anything else -> null.
export function parseBoxId(search: string): number | null {
  const match = /^#?\s*(?:sh-?)?\s*(\d{1,9})$/i.exec(search.trim());

  return match ? Number(match[1]) : null;
}

// "2026-12" -> [2026-12-01, 2027-01-01) in UTC.
export function monthRange(month: string): { gte: Date; lt: Date } {
  const [year, monthNumber] = month.split('-').map(Number);

  return {
    gte: new Date(Date.UTC(year, monthNumber - 1, 1)),
    lt: new Date(Date.UTC(year, monthNumber, 1)),
  };
}
