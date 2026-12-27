/**
 * Money utilities.
 *
 * Every monetary value in the application is stored and calculated as an
 * INTEGER number of minor units (paise for INR). Integers avoid floating-point
 * drift (0.1 + 0.2 !== 0.3). Rupees are only used at the UI boundary:
 * forms convert rupees -> paise on save and paise -> rupees on edit.
 */

/** Integer amount in the currency's minor unit (paise for INR). */
export type Paise = number;

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED';

export const CURRENCIES: { code: CurrencyCode; label: string }[] = [
  { code: 'INR', label: 'Indian Rupee (₹)' },
  { code: 'USD', label: 'US Dollar ($)' },
  { code: 'EUR', label: 'Euro (€)' },
  { code: 'GBP', label: 'British Pound (£)' },
  { code: 'AED', label: 'UAE Dirham (AED)' },
];

/** Removes binary floating-point noise before rounding (1.005 * 100 = 100.49999…). */
function roundHalfUp(value: number): number {
  const cleaned = Number(value.toFixed(6));
  return cleaned >= 0 ? Math.round(cleaned) : -Math.round(-cleaned);
}

/** Converts a rupee amount (number or numeric string) to integer paise. */
export function toPaise(rupees: number | string | null | undefined): Paise {
  if (rupees === null || rupees === undefined || rupees === '') return 0;
  const n = typeof rupees === 'string' ? Number(rupees.replace(/,/g, '')) : rupees;
  if (!Number.isFinite(n)) return 0;
  return roundHalfUp(n * 100);
}

/** Converts integer paise to rupees, for form fields and exports. */
export function fromPaise(paise: Paise | null | undefined): number {
  if (!paise) return 0;
  return paise / 100;
}

/** Quantity (may be fractional, e.g. 2.5 kg) × unit price in paise, rounded to the nearest paisa. */
export function multiplyQuantity(quantity: number, unitPrice: Paise): Paise {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0;
  return roundHalfUp(quantity * unitPrice);
}

/** Percentage of an amount, rounded to the nearest paisa (e.g. 5% GST). */
export function percentOf(amount: Paise, percent: number): Paise {
  if (!Number.isFinite(amount) || !Number.isFinite(percent)) return 0;
  return roundHalfUp((amount * percent) / 100);
}

export function sumPaise(values: Iterable<Paise>): Paise {
  let total = 0;
  for (const v of values) {
    total += Number.isFinite(v) ? v : 0;
  }
  return total;
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatter(currency: CurrencyCode, decimals: number): Intl.NumberFormat {
  const key = `${currency}|${decimals}`;
  let f = formatterCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    formatterCache.set(key, f);
  }
  return f;
}

export interface FormatMoneyOptions {
  currency?: CurrencyCode;
  /** Show paise (2 decimals). Default true. */
  decimals?: boolean;
  /** Indian compact notation: ₹1.25 L, ₹3.4 Cr. */
  compact?: boolean;
}

/** Formats paise using Indian digit grouping: 120000000 -> ₹12,00,000.00 */
export function formatMoney(paise: Paise | null | undefined, options: FormatMoneyOptions = {}): string {
  const currency = options.currency ?? 'INR';
  const value = (paise ?? 0) / 100;
  if (options.compact) {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    const symbol = formatter(currency, 0).format(0).replace(/[\d.,\s]/g, '');
    if (currency === 'INR') {
      if (abs >= 1e7) return `${sign}${symbol}${trim(abs / 1e7)} Cr`;
      if (abs >= 1e5) return `${sign}${symbol}${trim(abs / 1e5)} L`;
      if (abs >= 1e3) return `${sign}${symbol}${trim(abs / 1e3)} K`;
    } else {
      if (abs >= 1e6) return `${sign}${symbol}${trim(abs / 1e6)} M`;
      if (abs >= 1e3) return `${sign}${symbol}${trim(abs / 1e3)} K`;
    }
    return formatter(currency, 0).format(value);
  }
  return formatter(currency, options.decimals === false ? 0 : 2).format(value);
}

function trim(n: number): string {
  return n.toFixed(2).replace(/\.?0+$/, '');
}

/** Plain number with Indian grouping and 2 decimals, no currency symbol (for PDFs). */
export function formatAmountPlain(paise: Paise | null | undefined): string {
  return ((paise ?? 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toFixed(decimals)}%`;
}
