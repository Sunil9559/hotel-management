import { Expense } from './expense.model';
import { Investment } from './investment.model';
import { OrderHeader, OrderItem } from './order.model';
import { Purchase } from './purchase.model';
import { AppSettings, Category, Supplier } from './settings.model';
import { FinancialTransaction } from './transaction.model';

export const BACKUP_APP_ID = 'hotel-finance-portal';

/** Raw table contents, exactly as stored. */
export interface DatabaseSnapshot {
  investments: Investment[];
  orders: OrderHeader[];
  orderItems: OrderItem[];
  purchases: Purchase[];
  expenses: Expense[];
  transactions: FinancialTransaction[];
  categories: Category[];
  suppliers: Supplier[];
  settings: AppSettings[];
}

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  /** Database schema version the backup was taken from (see app-database.ts). */
  schemaVersion: number;
  exportedAt: string;
  data: DatabaseSnapshot;
}

export const SNAPSHOT_TABLES: (keyof DatabaseSnapshot)[] = [
  'investments',
  'orders',
  'orderItems',
  'purchases',
  'expenses',
  'transactions',
  'categories',
  'suppliers',
  'settings',
];
