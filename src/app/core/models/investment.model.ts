import { BaseEntity, EntityInput, ISODate, Paise, PaymentMethod, RecordStatus } from './common.model';

export type InvestmentType =
  | 'Initial Investment'
  | 'Additional Capital'
  | 'Equipment Investment'
  | 'Furniture Investment'
  | 'Renovation'
  | 'Infrastructure'
  | 'Other Investment';

export const INVESTMENT_TYPES: InvestmentType[] = [
  'Initial Investment',
  'Additional Capital',
  'Equipment Investment',
  'Furniture Investment',
  'Renovation',
  'Infrastructure',
  'Other Investment',
];

/**
 * Capital contributed to the business. Investments are tracked separately:
 * they are NOT revenue and NOT operating expenses.
 */
export interface Investment extends BaseEntity {
  date: ISODate;
  investorName: string;
  type: InvestmentType;
  amount: Paise;
  paymentMethod: PaymentMethod;
  description: string;
  notes: string;
  status: RecordStatus;
}

export type InvestmentInput = EntityInput<Investment>;
