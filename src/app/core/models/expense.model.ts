import { BaseEntity, EntityInput, ISODate, Paise, PaymentMethod, RecordStatus, SettlementStatus } from './common.model';

export const DEFAULT_EXPENSE_CATEGORIES: string[] = [
  'Electricity Bill',
  'Water Bill',
  'Gas',
  'Employee Salaries',
  'Rent',
  'Internet',
  'Maintenance',
  'Cleaning',
  'Transportation',
  'Repairs',
  'Packaging',
  'Marketing',
  'Other Expenses',
];

/** Operational (non-food) expense. */
export interface Expense extends BaseEntity {
  date: ISODate;
  category: string;
  title: string;
  amount: Paise;
  amountPaid: Paise;
  paymentMethod: PaymentMethod;
  paymentStatus: SettlementStatus;
  payee: string;
  description: string;
  notes: string;
  status: RecordStatus;
}

export type ExpenseInput = EntityInput<Expense>;
