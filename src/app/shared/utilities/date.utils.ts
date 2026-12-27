/**
 * Date utilities.
 *
 * All business dates are stored as local calendar dates in ISO form (YYYY-MM-DD).
 * Plain string comparison of such dates is chronological, which keeps range
 * filtering simple and free of time-zone drift. Range boundaries are always
 * INCLUSIVE on both ends.
 */

export type ISODate = string;

export interface DateRange {
  start: ISODate;
  end: ISODate;
}

export type PeriodPreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'this-week'
  | 'last-week'
  | 'last-7'
  | 'last-30'
  | 'this-month'
  | 'last-month'
  | 'this-year'
  | 'last-year'
  | 'this-fy'
  | 'last-fy'
  | 'custom';

export const PERIOD_PRESET_LABELS: Record<PeriodPreset, string> = {
  all: 'All Time',
  today: 'Today',
  yesterday: 'Yesterday',
  'this-week': 'This Week',
  'last-week': 'Last Week',
  'last-7': 'Last 7 Days',
  'last-30': 'Last 30 Days',
  'this-month': 'This Month',
  'last-month': 'Last Month',
  'this-year': 'This Year',
  'last-year': 'Last Year',
  'this-fy': 'This Financial Year',
  'last-fy': 'Last Financial Year',
  custom: 'Custom Range',
};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number): string => String(n).padStart(2, '0');

/** Converts a JS Date to a local YYYY-MM-DD string. */
export function toISODate(date: Date): ISODate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Parses YYYY-MM-DD as a local date at noon (noon avoids DST edge cases). */
export function parseISODate(iso: ISODate): Date {
  const match = ISO_PATTERN.exec(iso);
  if (!match) {
    throw new Error(`Invalid date "${iso}". Expected YYYY-MM-DD.`);
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
}

/** True when the value is a real calendar date in YYYY-MM-DD form (rejects 2025-02-30). */
export function isValidISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string') return false;
  const match = ISO_PATTERN.exec(value);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth(y, m);
}

export function daysInMonth(year: number, month1to12: number): number {
  return new Date(year, month1to12, 0).getDate();
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = parseISODate(iso);
  return toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12));
}

/** Adds calendar months, clamping the day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(iso: ISODate, months: number): ISODate {
  const d = parseISODate(iso);
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1, 12);
  const day = Math.min(d.getDate(), daysInMonth(target.getFullYear(), target.getMonth() + 1));
  return toISODate(new Date(target.getFullYear(), target.getMonth(), day, 12));
}

/** Week starts on Monday by default (weekStartsOn: 0 = Sunday, 1 = Monday). */
export function startOfWeek(iso: ISODate, weekStartsOn = 1): ISODate {
  const day = parseISODate(iso).getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  return addDays(iso, -diff);
}

export function endOfWeek(iso: ISODate, weekStartsOn = 1): ISODate {
  return addDays(startOfWeek(iso, weekStartsOn), 6);
}

export function startOfMonth(iso: ISODate): ISODate {
  return `${iso.slice(0, 7)}-01`;
}

export function endOfMonth(iso: ISODate): ISODate {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  return `${iso.slice(0, 7)}-${pad(daysInMonth(y, m))}`;
}

export function startOfYear(iso: ISODate): ISODate {
  return `${iso.slice(0, 4)}-01-01`;
}

export function endOfYear(iso: ISODate): ISODate {
  return `${iso.slice(0, 4)}-12-31`;
}

/** Financial year containing the date; startMonth is 1-12 (India: 4 = April). */
export function financialYearRange(iso: ISODate, startMonth = 4): DateRange {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const fyStartYear = m >= startMonth ? y : y - 1;
  const start = `${fyStartYear}-${pad(startMonth)}-01`;
  return { start, end: addDays(addMonths(start, 12), -1) };
}

/** Number of days from a to b (b - a). */
export function daysBetween(a: ISODate, b: ISODate): number {
  const ms = parseISODate(b).getTime() - parseISODate(a).getTime();
  return Math.round(ms / 86_400_000);
}

export function isInRange(date: ISODate, range: DateRange | null | undefined): boolean {
  if (!range) return true;
  return date >= range.start && date <= range.end;
}

export interface ResolvePresetOptions {
  today?: ISODate;
  financialYearStartMonth?: number;
  custom?: DateRange | null;
}

/** Resolves a preset to a concrete inclusive range. Returns null for "All Time". */
export function resolvePreset(preset: PeriodPreset, options: ResolvePresetOptions = {}): DateRange | null {
  const today = options.today ?? todayISO();
  const fyStart = options.financialYearStartMonth ?? 4;
  switch (preset) {
    case 'all':
      return null;
    case 'today':
      return { start: today, end: today };
    case 'yesterday': {
      const y = addDays(today, -1);
      return { start: y, end: y };
    }
    case 'this-week':
      return { start: startOfWeek(today), end: endOfWeek(today) };
    case 'last-week': {
      const ref = addDays(startOfWeek(today), -7);
      return { start: ref, end: addDays(ref, 6) };
    }
    case 'last-7':
      return { start: addDays(today, -6), end: today };
    case 'last-30':
      return { start: addDays(today, -29), end: today };
    case 'this-month':
      return { start: startOfMonth(today), end: endOfMonth(today) };
    case 'last-month': {
      const ref = addMonths(startOfMonth(today), -1);
      return { start: ref, end: endOfMonth(ref) };
    }
    case 'this-year':
      return { start: startOfYear(today), end: endOfYear(today) };
    case 'last-year': {
      const ref = `${Number(today.slice(0, 4)) - 1}-01-01`;
      return { start: ref, end: endOfYear(ref) };
    }
    case 'this-fy':
      return financialYearRange(today, fyStart);
    case 'last-fy':
      return financialYearRange(addMonths(financialYearRange(today, fyStart).start, -1), fyStart);
    case 'custom': {
      const c = options.custom;
      if (c && isValidISODate(c.start) && isValidISODate(c.end)) {
        return c.start <= c.end ? { ...c } : { start: c.end, end: c.start };
      }
      return { start: today, end: today };
    }
  }
}

/** True when the range covers whole calendar months exactly. */
function isWholeMonths(range: DateRange): boolean {
  return range.start === startOfMonth(range.start) && range.end === endOfMonth(range.end);
}

/**
 * The comparable period immediately before the given range.
 * Whole-month ranges shift by whole months (so March compares with February,
 * not "the 31 days before March"); other ranges shift by their length in days.
 */
export function previousPeriod(range: DateRange): DateRange {
  if (isWholeMonths(range)) {
    const months =
      (Number(range.end.slice(0, 4)) - Number(range.start.slice(0, 4))) * 12 +
      (Number(range.end.slice(5, 7)) - Number(range.start.slice(5, 7))) +
      1;
    const start = addMonths(range.start, -months);
    return { start, end: addDays(range.start, -1) };
  }
  const length = daysBetween(range.start, range.end) + 1;
  return { start: addDays(range.start, -length), end: addDays(range.start, -1) };
}

export function eachDay(range: DateRange): ISODate[] {
  const days: ISODate[] = [];
  let cursor = range.start;
  // Hard cap protects the UI from accidentally enormous ranges.
  while (cursor <= range.end && days.length < 3700) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

/** Month keys (YYYY-MM) covered by the range. */
export function eachMonth(range: DateRange): string[] {
  const months: string[] = [];
  let cursor = startOfMonth(range.start);
  while (cursor <= range.end && months.length < 600) {
    months.push(cursor.slice(0, 7));
    cursor = addMonths(cursor, 1);
  }
  return months;
}

/** Week start dates (Mondays) for every week touching the range. */
export function eachWeek(range: DateRange): ISODate[] {
  const weeks: ISODate[] = [];
  let cursor = startOfWeek(range.start);
  while (cursor <= range.end && weeks.length < 600) {
    weeks.push(cursor);
    cursor = addDays(cursor, 7);
  }
  return weeks;
}

export function monthLabel(monthKey: string): string {
  const y = monthKey.slice(0, 4);
  const m = Number(monthKey.slice(5, 7));
  return `${MONTHS_SHORT[m - 1]} ${y}`;
}

export type DateFormat = 'dd/MM/yyyy' | 'dd-MMM-yyyy' | 'yyyy-MM-dd' | 'MM/dd/yyyy' | 'd MMM yyyy';

export const DATE_FORMATS: DateFormat[] = ['dd/MM/yyyy', 'dd-MMM-yyyy', 'd MMM yyyy', 'yyyy-MM-dd', 'MM/dd/yyyy'];

export function formatDate(iso: ISODate | null | undefined, format: DateFormat = 'dd/MM/yyyy'): string {
  if (!iso) return '';
  // Accept full ISO timestamps too (createdAt / updatedAt).
  let dateOnly = iso.slice(0, 10);
  if (iso.length > 10) {
    const parsed = new Date(iso);
    if (!isNaN(parsed.getTime())) dateOnly = toISODate(parsed);
  }
  if (!isValidISODate(dateOnly)) return iso;
  const y = dateOnly.slice(0, 4);
  const m = dateOnly.slice(5, 7);
  const d = dateOnly.slice(8, 10);
  const mon = MONTHS_SHORT[Number(m) - 1];
  switch (format) {
    case 'dd/MM/yyyy':
      return `${d}/${m}/${y}`;
    case 'dd-MMM-yyyy':
      return `${d}-${mon}-${y}`;
    case 'd MMM yyyy':
      return `${Number(d)} ${mon} ${y}`;
    case 'yyyy-MM-dd':
      return dateOnly;
    case 'MM/dd/yyyy':
      return `${m}/${d}/${y}`;
  }
}

export function formatDateTime(isoTimestamp: string | null | undefined, format: DateFormat = 'dd/MM/yyyy'): string {
  if (!isoTimestamp) return '';
  const d = new Date(isoTimestamp);
  if (isNaN(d.getTime())) return isoTimestamp;
  return `${formatDate(toISODate(d), format)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function describeRange(range: DateRange | null, format: DateFormat = 'dd/MM/yyyy'): string {
  if (!range) return 'All Time';
  if (range.start === range.end) return formatDate(range.start, format);
  return `${formatDate(range.start, format)} – ${formatDate(range.end, format)}`;
}
