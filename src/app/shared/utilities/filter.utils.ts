import { DateRange, PeriodPreset, isInRange, resolvePreset } from './date.utils';
import { toPaise } from './money.utils';

export interface ListFilterValue {
  search: string;
  preset: PeriodPreset;
  from: string;
  to: string;
  category: string;
  status: string;
  status2: string;
  /** Rupees as typed by the user (converted to paise when filtering). */
  min: number | null;
  max: number | null;
}

export const EMPTY_LIST_FILTER: ListFilterValue = {
  search: '',
  preset: 'all',
  from: '',
  to: '',
  category: '',
  status: '',
  status2: '',
  min: null,
  max: null,
};

export interface FilterAccessors<T> {
  date: (row: T) => string;
  search: (row: T) => (string | number | null | undefined)[];
  amount?: (row: T) => number;
  category?: (row: T) => string;
  status?: (row: T) => string;
  status2?: (row: T) => string;
}

export function listFilterRange(filter: ListFilterValue, fyStartMonth = 4): DateRange | null {
  if (filter.preset === 'custom') {
    if (!filter.from && !filter.to) return null;
    return { start: filter.from || '0000-01-01', end: filter.to || '9999-12-31' };
  }
  return resolvePreset(filter.preset, { financialYearStartMonth: fyStartMonth });
}

/** Applies search, date range, category, status and amount range filters. */
export function applyListFilter<T>(rows: T[], filter: ListFilterValue, accessors: FilterAccessors<T>, fyStartMonth = 4): T[] {
  const range = listFilterRange(filter, fyStartMonth);
  const terms = filter.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const min = filter.min !== null && filter.min !== undefined && String(filter.min) !== '' ? toPaise(filter.min) : null;
  const max = filter.max !== null && filter.max !== undefined && String(filter.max) !== '' ? toPaise(filter.max) : null;

  return rows.filter((row) => {
    if (!isInRange(accessors.date(row), range)) return false;
    if (filter.category && accessors.category && accessors.category(row) !== filter.category) return false;
    if (filter.status && accessors.status && accessors.status(row) !== filter.status) return false;
    if (filter.status2 && accessors.status2 && accessors.status2(row) !== filter.status2) return false;
    if (accessors.amount) {
      const amount = accessors.amount(row);
      if (min !== null && amount < min) return false;
      if (max !== null && amount > max) return false;
    }
    if (terms.length) {
      const haystack = accessors
        .search(row)
        .filter((v) => v !== null && v !== undefined)
        .join(' ')
        .toLowerCase();
      if (!terms.every((t) => haystack.includes(t))) return false;
    }
    return true;
  });
}

export function isFilterActive(filter: ListFilterValue): boolean {
  return (
    !!filter.search ||
    filter.preset !== 'all' ||
    !!filter.category ||
    !!filter.status ||
    !!filter.status2 ||
    (filter.min !== null && String(filter.min) !== '') ||
    (filter.max !== null && String(filter.max) !== '')
  );
}
