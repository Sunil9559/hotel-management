import { ISODate } from '../../shared/utilities/date.utils';
import { Paise } from '../../shared/utilities/money.utils';

export type { ISODate, Paise };

/** Fields shared by every persisted entity. Timestamps are full ISO-8601 strings. */
export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
}

/** Input shape for create/update: the system manages id and timestamps. */
export type EntityInput<T extends BaseEntity> = Omit<T, 'id' | 'createdAt' | 'updatedAt'>;

export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Cheque' | 'Other';
export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Cheque', 'Other'];

/** Payment status of a customer order. */
export type PaymentStatus = 'Paid' | 'Partially Paid' | 'Unpaid' | 'Refunded';
export const PAYMENT_STATUSES: PaymentStatus[] = ['Paid', 'Partially Paid', 'Unpaid', 'Refunded'];

/** Payment status of money the hotel owes (purchases, expenses). */
export type SettlementStatus = 'Paid' | 'Partially Paid' | 'Unpaid';
export const SETTLEMENT_STATUSES: SettlementStatus[] = ['Paid', 'Partially Paid', 'Unpaid'];

/**
 * "Void" marks an entry made in error. Void records stay in history for
 * traceability but are excluded from every total and from the ledger.
 */
export type RecordStatus = 'Active' | 'Void';
export const RECORD_STATUSES: RecordStatus[] = ['Active', 'Void'];
