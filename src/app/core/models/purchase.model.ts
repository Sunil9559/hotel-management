import { BaseEntity, EntityInput, ISODate, Paise, PaymentMethod, RecordStatus, SettlementStatus } from './common.model';

export const DEFAULT_FOOD_CATEGORIES: string[] = [
  'Aata (Flour)',
  'Dal (Lentils)',
  'Rice',
  'Vegetables',
  'Milk',
  'Oil',
  'Ghee',
  'Spices',
  'Sugar',
  'Salt',
  'Fruits',
  'Dairy Products',
  'Meat',
  'Other Kitchen Essentials',
];

export type PurchaseUnit = 'KG' | 'GM' | 'L' | 'ML' | 'PCS' | 'Packet' | 'Bag' | 'Box' | 'Other';
export const PURCHASE_UNITS: { value: PurchaseUnit; label: string }[] = [
  { value: 'KG', label: 'Kilogram (KG)' },
  { value: 'GM', label: 'Gram (GM)' },
  { value: 'L', label: 'Liter (L)' },
  { value: 'ML', label: 'Milliliter (ML)' },
  { value: 'PCS', label: 'Piece (PCS)' },
  { value: 'Packet', label: 'Packet' },
  { value: 'Bag', label: 'Bag' },
  { value: 'Box', label: 'Box' },
  { value: 'Other', label: 'Other' },
];

/** Kitchen raw-material purchase. Counted as "Food Expenses" — never also as "Other Expenses". */
export interface Purchase extends BaseEntity {
  date: ISODate;
  supplierName: string;
  productName: string;
  category: string;
  quantity: number;
  unit: PurchaseUnit;
  unitPrice: Paise;
  /** quantity × unitPrice. */
  totalAmount: Paise;
  amountPaid: Paise;
  paymentMethod: PaymentMethod;
  paymentStatus: SettlementStatus;
  invoiceNumber: string;
  description: string;
  notes: string;
  status: RecordStatus;
}

export type PurchaseInput = EntityInput<Purchase>;
