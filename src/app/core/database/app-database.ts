import Dexie, { Table, Transaction } from 'dexie';
import {
  AppSettings,
  Category,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_FOOD_CATEGORIES,
  DEFAULT_SETTINGS,
  Expense,
  FinancialTransaction,
  Investment,
  OrderHeader,
  OrderItem,
  Purchase,
  Supplier,
} from '../models';

export const DATABASE_NAME = 'HotelFinancePortalDB';

/**
 * Current schema version. Bump it together with a new `this.version(n)` block
 * below whenever the schema changes; backups record this number.
 */
export const SCHEMA_VERSION = 2;

/**
 * IndexedDB schema (via Dexie).
 *
 * Only indexed fields are listed in `stores()`; every other property is stored
 * as-is. Indexes exist for the fields used in queries and lookups.
 *
 * MIGRATIONS — how to evolve the schema without losing data:
 *
 *   this.version(3)
 *     .stores({ expenses: 'id, date, category, paymentStatus, status, payee' })
 *     .upgrade(async (tx) => {
 *       await tx.table('expenses').toCollection().modify((e) => { e.payee ??= ''; });
 *     });
 *
 * Keep every previous version block; Dexie runs the upgrade chain for
 * browsers that are several versions behind.
 */
export class AppDatabase extends Dexie {
  investments!: Table<Investment, string>;
  orders!: Table<OrderHeader, string>;
  orderItems!: Table<OrderItem, string>;
  purchases!: Table<Purchase, string>;
  expenses!: Table<Expense, string>;
  transactions!: Table<FinancialTransaction, string>;
  categories!: Table<Category, string>;
  suppliers!: Table<Supplier, string>;
  settings!: Table<AppSettings, string>;

  constructor(name: string = DATABASE_NAME) {
    super(name);

    this.version(1).stores({
      investments: 'id, date, type, investorName, status',
      orders: 'id, date, status, paymentStatus',
      orderItems: 'id, orderId',
      purchases: 'id, date, category, supplierName, productName, paymentStatus, status',
      expenses: 'id, date, category, paymentStatus, status',
      transactions: 'id, date, type, sourceType, sourceId, paymentMethod',
      categories: 'id, kind, name, [kind+name]',
      suppliers: 'id, &name',
      settings: 'id',
    });

    // v2: investments are cash OUT (owner's point of view), not cash in.
    // Flip the stored ledger lines of existing investments. No index changes.
    this.version(2).stores({}).upgrade(async (tx) => {
      await tx
        .table<FinancialTransaction, string>('transactions')
        .where('sourceType')
        .equals('investment')
        .modify((t) => {
          if (t.credit > 0 && t.debit === 0) {
            t.debit = t.credit;
            t.credit = 0;
          }
        });
    });

    this.on('populate', (tx: Transaction) => seedDefaults(tx));
  }
}

/** Default lookup data written once when the database is first created (or after "Clear all data"). */
export function defaultCategories(timestamp: string): Category[] {
  const make = (kind: 'food' | 'expense', name: string, index: number): Category => ({
    id: `CAT-${kind.toUpperCase()}-${String(index + 1).padStart(2, '0')}`,
    kind,
    name,
    parent: null,
    isSystem: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  return [
    ...DEFAULT_FOOD_CATEGORIES.map((n, i) => make('food', n, i)),
    ...DEFAULT_EXPENSE_CATEGORIES.map((n, i) => make('expense', n, i)),
  ];
}

export function defaultSettings(timestamp: string): AppSettings {
  return { ...DEFAULT_SETTINGS, createdAt: timestamp, updatedAt: timestamp };
}

function seedDefaults(tx: Transaction): void {
  const now = new Date().toISOString();
  tx.table('categories').bulkAdd(defaultCategories(now));
  tx.table('settings').add(defaultSettings(now));
}
