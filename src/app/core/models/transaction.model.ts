import { BaseEntity, ISODate, Paise, PaymentMethod, PaymentStatus } from './common.model';

export type TransactionType =
  | 'Investment'
  | 'Sale'
  | 'Refund'
  | 'Food Purchase'
  | 'Operational Expense'
  | 'Other Income'
  | 'Other Payment';

export const TRANSACTION_TYPES: TransactionType[] = [
  'Investment',
  'Sale',
  'Refund',
  'Food Purchase',
  'Operational Expense',
  'Other Income',
  'Other Payment',
];

/** Types a user may enter by hand; all others are generated from source records. */
export const MANUAL_TRANSACTION_TYPES: TransactionType[] = ['Other Income', 'Other Payment'];

export type TransactionSource = 'investment' | 'order' | 'purchase' | 'expense' | 'manual';

/**
 * A ledger line.
 *
 * Ledger lines for investments, orders, purchases and expenses are GENERATED
 * from their source record (sourceType + sourceId) inside the same database
 * transaction that saves the source. On every save the lines for that source
 * are replaced, so a source can never be counted twice and edits/deletes are
 * always reflected. Only 'manual' lines (Other Income / Other Payment) are
 * edited directly.
 *
 * credit/debit hold the gross amount of the activity; settledAmount is the
 * part that has actually moved as cash. Cash-flow figures use settledAmount.
 */
export interface FinancialTransaction extends BaseEntity {
  date: ISODate;
  type: TransactionType;
  sourceType: TransactionSource;
  sourceId: string | null;
  description: string;
  credit: Paise;
  debit: Paise;
  settledAmount: Paise;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  notes: string;
}

export interface ManualTransactionInput {
  date: ISODate;
  type: 'Other Income' | 'Other Payment';
  description: string;
  amount: Paise;
  paymentMethod: PaymentMethod;
  notes: string;
}
