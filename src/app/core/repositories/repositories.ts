import {
  AppSettings,
  Category,
  CategoryKind,
  DatabaseSnapshot,
  Expense,
  ExpenseInput,
  FinancialTransaction,
  Investment,
  InvestmentInput,
  ManualTransactionInput,
  Order,
  OrderWrite,
  Purchase,
  PurchaseInput,
  Supplier,
} from '../models';

/**
 * Repository contracts.
 *
 * The application (services and components) depends ONLY on these abstract
 * classes. They are bound to IndexedDB implementations in app.config.ts via
 * provideDexieRepositories(). To move to a REST API + SQL Server later,
 * write Http* implementations of the same classes and change that one
 * provider call — no component or business-logic changes are needed.
 *
 * Every write that touches financial data must keep the ledger
 * (transactions) consistent within the same atomic operation.
 */

export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`${entity} "${id}" was not found. It may have been deleted.`);
    this.name = 'NotFoundError';
  }
}

export abstract class CrudRepository<T, TInput> {
  abstract getAll(): Promise<T[]>;
  abstract getById(id: string): Promise<T | undefined>;
  abstract create(input: TInput): Promise<T>;
  abstract update(id: string, input: TInput): Promise<T>;
  abstract delete(id: string): Promise<void>;
}

export abstract class InvestmentRepository extends CrudRepository<Investment, InvestmentInput> {}

export abstract class OrderRepository extends CrudRepository<Order, OrderWrite> {}

export abstract class PurchaseRepository extends CrudRepository<Purchase, PurchaseInput> {}

export abstract class ExpenseRepository extends CrudRepository<Expense, ExpenseInput> {}

export abstract class TransactionRepository {
  abstract getAll(): Promise<FinancialTransaction[]>;
  abstract getById(id: string): Promise<FinancialTransaction | undefined>;
  /** Only Other Income / Other Payment lines may be created by hand. */
  abstract createManual(input: ManualTransactionInput): Promise<FinancialTransaction>;
  abstract updateManual(id: string, input: ManualTransactionInput): Promise<FinancialTransaction>;
  abstract deleteManual(id: string): Promise<void>;
  /** Regenerates every source-linked ledger line from its source record. Returns the line count. */
  abstract rebuildLedger(): Promise<number>;
}

export abstract class CategoryRepository {
  abstract getAll(): Promise<Category[]>;
  abstract create(kind: CategoryKind, name: string, parent?: string | null): Promise<Category>;
  abstract delete(id: string): Promise<void>;
}

export abstract class SupplierRepository {
  abstract getAll(): Promise<Supplier[]>;
  abstract create(input: Pick<Supplier, 'name' | 'phone' | 'notes'>): Promise<Supplier>;
  abstract update(id: string, input: Pick<Supplier, 'name' | 'phone' | 'notes'>): Promise<Supplier>;
  abstract delete(id: string): Promise<void>;
}

export abstract class SettingsRepository {
  abstract get(): Promise<AppSettings>;
  abstract save(changes: Partial<AppSettings>): Promise<AppSettings>;
}

export abstract class DataManagementRepository {
  abstract schemaVersion(): number;
  abstract exportSnapshot(): Promise<DatabaseSnapshot>;
  /** 'replace' wipes the database first; 'merge' upserts by id. The ledger is rebuilt afterwards. */
  abstract restoreSnapshot(snapshot: DatabaseSnapshot, mode: 'replace' | 'merge'): Promise<void>;
  /** Deletes every record and restores default categories and settings. */
  abstract clearAll(): Promise<void>;
  /** Deletes records whose id contains "-DEMO-". Returns the number of source records removed. */
  abstract removeDemoData(): Promise<number>;
}
