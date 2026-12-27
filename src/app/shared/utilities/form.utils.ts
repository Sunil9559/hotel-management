import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { isValidISODate, todayISO, addDays } from './date.utils';

/** Custom validators shared by every form. */
export class AppValidators {
  /** Amount strictly greater than zero (rupees). */
  static positiveAmount: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
    if (c.value === null || c.value === '' || c.value === undefined) return null;
    const n = Number(c.value);
    if (!Number.isFinite(n)) return { number: true };
    return n > 0 ? null : { positive: true };
  };

  /** Zero or greater. */
  static nonNegative: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
    if (c.value === null || c.value === '' || c.value === undefined) return null;
    const n = Number(c.value);
    if (!Number.isFinite(n)) return { number: true };
    return n >= 0 ? null : { nonNegative: true };
  };

  /** At most two decimal places (paise precision). */
  static maxTwoDecimals: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
    if (c.value === null || c.value === '' || c.value === undefined) return null;
    return /^-?\d+(\.\d{1,2})?$/.test(String(c.value)) ? null : { decimals: true };
  };

  /** Valid calendar date, not more than a year in the future (catches typos like 2062). */
  static businessDate: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
    if (!c.value) return null;
    if (!isValidISODate(c.value)) return { date: true };
    if (c.value > addDays(todayISO(), 366)) return { futureDate: true };
    if (c.value < '2000-01-01') return { pastDate: true };
    return null;
  };

  /** Optional phone: 10-digit Indian mobile/landline, optional +91 / 0 prefix; spaces and dashes allowed. */
  static phone: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
    if (!c.value) return null;
    const digits = String(c.value).replace(/[\s-]/g, '');
    return /^(\+91|0)?[1-9]\d{9}$/.test(digits) ? null : { phone: true };
  };

  static percent: ValidatorFn = Validators.compose([Validators.min(0), Validators.max(100)])!;
}

/** Human-readable message for the first error on a control. */
export function errorMessage(control: AbstractControl | null, label = 'This field'): string {
  if (!control || !control.errors) return '';
  const e = control.errors;
  if (e['required']) return `${label} is required.`;
  if (e['positive']) return `${label} must be greater than zero.`;
  if (e['nonNegative'] || e['min']) return `${label} cannot be negative.`;
  if (e['max']) return `${label} is too large (max ${e['max'].max}).`;
  if (e['number']) return `${label} must be a number.`;
  if (e['decimals']) return `${label} can have at most 2 decimal places.`;
  if (e['date']) return 'Enter a valid date.';
  if (e['futureDate']) return 'Date is too far in the future.';
  if (e['pastDate']) return 'Date is too far in the past.';
  if (e['phone']) return 'Enter a valid 10-digit phone number.';
  if (e['email']) return 'Enter a valid email address.';
  if (e['maxlength']) return `${label} must be at most ${e['maxlength'].requiredLength} characters.`;
  if (e['exceedsTotal']) return `${label} cannot exceed the total.`;
  return `${label} is invalid.`;
}
