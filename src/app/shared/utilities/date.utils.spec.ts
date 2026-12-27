import {
  addDays,
  addMonths,
  eachMonth,
  endOfMonth,
  financialYearRange,
  formatDate,
  isValidISODate,
  previousPeriod,
  resolvePreset,
  startOfWeek,
} from './date.utils';

describe('date utils', () => {
  it('validates real calendar dates', () => {
    expect(isValidISODate('2024-02-29')).toBeTrue(); // leap year
    expect(isValidISODate('2025-02-29')).toBeFalse();
    expect(isValidISODate('2025-13-01')).toBeFalse();
    expect(isValidISODate('2025-1-01')).toBeFalse();
    expect(isValidISODate(null)).toBeFalse();
  });

  it('adds days across month and year transitions', () => {
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
  });

  it('adds months with day clamping', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  });

  it('weeks start on Monday', () => {
    expect(startOfWeek('2026-12-22')).toBe('2026-12-21'); // Tue -> Mon
    expect(startOfWeek('2026-12-27')).toBe('2026-12-21'); // Sun -> Mon
    expect(startOfWeek('2026-12-21')).toBe('2026-12-21');
  });

  it('month ends handle February', () => {
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28');
    expect(endOfMonth('2024-02-10')).toBe('2024-02-29');
  });

  it('resolves presets relative to today', () => {
    const today = '2026-12-22';
    expect(resolvePreset('today', { today })).toEqual({ start: today, end: today });
    expect(resolvePreset('yesterday', { today })).toEqual({ start: '2026-12-21', end: '2026-12-21' });
    expect(resolvePreset('this-week', { today })).toEqual({ start: '2026-12-21', end: '2026-12-27' });
    expect(resolvePreset('last-week', { today })).toEqual({ start: '2026-12-14', end: '2026-12-20' });
    expect(resolvePreset('this-month', { today })).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(resolvePreset('last-month', { today })).toEqual({ start: '2026-11-01', end: '2026-11-30' });
    expect(resolvePreset('this-year', { today })).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(resolvePreset('last-year', { today })).toEqual({ start: '2025-01-01', end: '2025-12-31' });
    expect(resolvePreset('all', { today })).toBeNull();
  });

  it('last month in January is December of the previous year', () => {
    expect(resolvePreset('last-month', { today: '2026-01-15' })).toEqual({ start: '2025-12-01', end: '2025-12-31' });
  });

  it('normalizes reversed custom ranges', () => {
    expect(resolvePreset('custom', { custom: { start: '2026-05-10', end: '2026-05-01' } })).toEqual({ start: '2026-05-01', end: '2026-05-10' });
  });

  it('computes Indian financial years (April start)', () => {
    expect(financialYearRange('2026-03-31', 4)).toEqual({ start: '2025-04-01', end: '2026-03-31' });
    expect(financialYearRange('2026-04-01', 4)).toEqual({ start: '2026-04-01', end: '2027-03-31' });
    expect(resolvePreset('last-fy', { today: '2026-12-22', financialYearStartMonth: 4 })).toEqual({ start: '2025-04-01', end: '2026-03-31' });
  });

  it('previous period of a month is the previous calendar month', () => {
    expect(previousPeriod({ start: '2026-03-01', end: '2026-03-31' })).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(previousPeriod({ start: '2026-01-01', end: '2026-12-31' })).toEqual({ start: '2025-01-01', end: '2025-12-31' });
    expect(previousPeriod({ start: '2026-12-21', end: '2026-12-27' })).toEqual({ start: '2026-12-14', end: '2026-12-20' });
  });

  it('enumerates months', () => {
    expect(eachMonth({ start: '2025-11-15', end: '2026-02-03' })).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('formats dates', () => {
    expect(formatDate('2026-12-05', 'dd/MM/yyyy')).toBe('05/12/2026');
    expect(formatDate('2026-12-05', 'dd-MMM-yyyy')).toBe('05-Dec-2026');
    expect(formatDate('2026-12-05', 'd MMM yyyy')).toBe('5 Dec 2026');
  });
});
