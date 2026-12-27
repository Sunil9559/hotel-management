import { DateFormat } from '../../shared/utilities/date.utils';
import { CurrencyCode, Paise } from '../../shared/utilities/money.utils';
import { BaseEntity, PaymentMethod } from './common.model';

export type CategoryKind = 'food' | 'expense' | 'product';

/**
 * Lookup values. 'food' = purchase categories, 'expense' = expense categories,
 * 'product' = known kitchen products (parent = the food category they belong to).
 */
export interface Category extends BaseEntity {
  kind: CategoryKind;
  name: string;
  parent: string | null;
  isSystem: boolean;
}

export interface Supplier extends BaseEntity {
  name: string;
  phone: string;
  notes: string;
}

/**
 * Revenue recognition rule.
 *  - 'completed':          every Completed order is revenue (accrual; default).
 *  - 'completed-and-paid': only Completed orders that are fully Paid.
 */
export type RevenueRecognitionRule = 'completed' | 'completed-and-paid';

export interface RevenueRules {
  recognition: RevenueRecognitionRule;
  /** Refunds on recognized orders reduce revenue (default true). Refunds always reduce cash. */
  deductRefunds: boolean;
}

export interface AppSettings extends BaseEntity {
  // Hotel information
  hotelName: string;
  address: string;
  phone: string;
  email: string;
  gstNumber: string;
  logoDataUrl: string;
  // Financial
  currency: CurrencyCode;
  taxPercent: number;
  defaultPaymentMethod: PaymentMethod;
  financialYearStartMonth: number;
  dateFormat: DateFormat;
  openingCashBalance: Paise;
  // Revenue / order rules
  revenueRecognition: RevenueRecognitionRule;
  deductRefundsFromRevenue: boolean;
  autoMarkPaidOnCompletion: boolean;
  // Dashboard preferences
  dashboardDefaultPeriod: 'today' | 'this-week' | 'this-month' | 'this-year';
  dashboardTrendMonths: number;
}

export const SETTINGS_ID = 'app';

export const DEFAULT_SETTINGS: AppSettings = {
  id: SETTINGS_ID,
  createdAt: '',
  updatedAt: '',
  hotelName: 'My Hotel',
  address: '',
  phone: '',
  email: '',
  gstNumber: '',
  logoDataUrl: '',
  currency: 'INR',
  taxPercent: 5,
  defaultPaymentMethod: 'Cash',
  financialYearStartMonth: 4,
  dateFormat: 'dd/MM/yyyy',
  openingCashBalance: 0,
  revenueRecognition: 'completed',
  deductRefundsFromRevenue: true,
  autoMarkPaidOnCompletion: false,
  dashboardDefaultPeriod: 'this-month',
  dashboardTrendMonths: 12,
};

export function revenueRulesFrom(settings: Pick<AppSettings, 'revenueRecognition' | 'deductRefundsFromRevenue'>): RevenueRules {
  return { recognition: settings.revenueRecognition, deductRefunds: settings.deductRefundsFromRevenue };
}
