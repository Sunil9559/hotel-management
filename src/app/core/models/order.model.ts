import { BaseEntity, ISODate, Paise, PaymentMethod, PaymentStatus } from './common.model';

export type OrderStatus = 'Pending' | 'In Preparation' | 'Ready' | 'Completed' | 'Cancelled';
export const ORDER_STATUSES: OrderStatus[] = ['Pending', 'In Preparation', 'Ready', 'Completed', 'Cancelled'];

/** Statuses that count as "open" (not yet completed, not cancelled). */
export const OPEN_ORDER_STATUSES: OrderStatus[] = ['Pending', 'In Preparation', 'Ready'];

/** A line on an order. Stored in the `orderItems` table, linked by orderId. */
export interface OrderItem {
  id: string;
  orderId: string;
  lineNo: number;
  name: string;
  quantity: number;
  unitPrice: Paise;
  /** quantity × unitPrice, rounded to the paisa. */
  total: Paise;
  createdAt: string;
  updatedAt: string;
}

/**
 * Order header as stored in the `orders` table.
 *
 * subtotal / taxAmount / total are stored as an invoice snapshot: the tax rate
 * in Settings can change later, and a past bill must not change with it. They
 * are always recomputed from the items by FinancialCalculationService on save,
 * never typed by the user.
 */
export interface OrderHeader extends BaseEntity {
  date: ISODate;
  customerName: string;
  customerPhone: string;
  subtotal: Paise;
  discount: Paise;
  taxPercent: number;
  taxAmount: Paise;
  total: Paise;
  /** Cash actually collected from the customer (gross, before refunds). */
  amountPaid: Paise;
  /** Cash returned to the customer. */
  refundAmount: Paise;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  /** Set when the order first reaches Completed. */
  completedAt: string | null;
  notes: string;
}

export interface Order extends OrderHeader {
  items: OrderItem[];
}

export interface OrderItemDraft {
  name: string;
  quantity: number;
  unitPrice: Paise;
}

/** What the order form produces; totals are derived by the calculation service. */
export interface OrderDraft {
  date: ISODate;
  customerName: string;
  customerPhone: string;
  items: OrderItemDraft[];
  discount: Paise;
  taxPercent: number;
  amountPaid: Paise;
  refundAmount: Paise;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  notes: string;
}

/** Fully computed record handed to the repository. */
export type OrderWrite = Omit<OrderHeader, 'id' | 'createdAt' | 'updatedAt' | 'completedAt'> & {
  items: (OrderItemDraft & { total: Paise })[];
};
