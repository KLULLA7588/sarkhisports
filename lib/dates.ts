export const TIMEZONE = 'Asia/Kolkata';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function pad(n: number, len: number): string {
  return String(n).padStart(len, '0');
}

/** Get the date parts (y, m, d) for a date in a timezone. */
export function zonedParts(date: Date, tz: string = TIMEZONE): { y: number; m: number; d: number } {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const [y, m, d] = fmt.format(date).split('-').map(Number);
  return { y, m, d };
}

/** yyyy-mm-dd of "today" in the given timezone. */
export function todayISO(tz: string = TIMEZONE): string {
  const { y, m, d } = zonedParts(new Date(), tz);
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/** yyyy-mm for "now" in the given timezone. */
export function currentMonth(tz: string = TIMEZONE): string {
  const { y, m } = zonedParts(new Date(), tz);
  return `${y}-${pad2(m)}`;
}

/** yyyy-mm-dd for a Date shifted by N days (calendar approximation). */
export function isoDaysAgo(days: number, tz: string = TIMEZONE): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - days);
  const { y, m, d } = zonedParts(dt, tz);
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/** dd/mm/yyyy from yyyy-mm-dd text. */
export function toDMY(iso: string | null | undefined): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

/** dd-mm-yyyy from yyyy-mm-dd text. */
export function toDMYDash(iso: string | null | undefined): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}-${m}-${y}`;
}

/** "d M Y" e.g. 3 Dec 2026 from yyyy-mm-dd. */
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function toD_M_Y(iso: string | null | undefined): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  const mi = Number(m) - 1;
  if (mi < 0 || mi > 11) return iso;
  return `${Number(d)} ${MONTHS_SHORT[mi]} ${y}`;
}

/** Format a timestamptz date (UTC string) as yyyy-mm-dd in a timezone. */
export function tsToISO(ts: string | null | undefined, tz: string = TIMEZONE): string {
  if (!ts) return '';
  const { y, m, d } = zonedParts(new Date(ts), tz);
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function money(n: number): string {
  return `₹ ${(n ?? 0).toFixed(2)}`;
}

export function moneyPlain(n: number): string {
  return (n ?? 0).toFixed(2);
}

/** Indian-grouped rupee string, e.g. ₹ 1,23,456.00 */
export function moneyINR(n: number): string {
  return `₹ ${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
