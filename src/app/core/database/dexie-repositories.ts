import { EnvironmentProviders, Injectable, Provider, inject, makeEnvironmentProviders } from '@angular/core';
import { Table } from 'dexie';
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
  MANUAL_TRANSACTION_TYPES,
  Order,
  OrderHeader,
  OrderItem,
  OrderWrite,
  Purchase,
  PurchaseInput,
  SETTINGS_ID,
  SNAPSHOT_TABLES,
  Supplier,
} from '../models';
import {
  CategoryRepository,
  DataManagementRepository,
  ExpenseRepository,
  InvestmentRepository,
  NotFoundError,
  OrderRepository,
  PurchaseRepository,
  SettingsRepository,
  SupplierRepository,
  TransactionRepository,
} from '../repositories/repositories';
import { DataChangeService } from '../services/data-change.service';
import {
  LedgerLine,
  ledgerForExpense,
  ledgerForInvestment,
  ledgerForManual,
  ledgerForOrder,
  ledgerForPurchase,
} from '../services/ledger-rules';
import { generateId, nowTimestamp } from '../../shared/utilities/id.utils';
import { AppDatabase, SCHEMA_VERSION, defaultCategories, defaultSettings } from './app-database';
import { DatabaseService } from './database.service';

const byDateDesc = <T extends { date: string; createdAt: string }>(a: T, b: T) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

/**
 * Replaces all ledger lines of one source record. Must be called inside a
 * Dexie transaction that includes the `transactions` table.
 */
async function syncLedger(db: AppDatabase, sourceId: string, lines: LedgerLine[]): Promise<void> {
  const existing = await db.transactions.where('sourceId').equals(sourceId).toArray();
  const createdById = new Map(existing.map((t) => [t.id, t.createdAt]));
  await db.transactions.where('sourceId').equals(sourceId).delete();
  if (!lines.length) return;
  const now = nowTimestamp();
  await db.transactions.bulkAdd(lines.map((l) => ({ ...l, createdAt: createdById.get(l.id) ?? now, updatedAt: now })));
}

/** Adds a lookup value (category/product) if no value with the same name exists (case-insensitive). */
async function ensureCategory(db: AppDatabase, kind: CategoryKind, name: string, parent: string | null = null): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  const existing = await db.categories
    .where('kind')
    .equals(kind)
    .filter((c) => c.name.toLowerCase() === trimmed.toLowerCase())
    .first();
  if (existing) return;
  const now = nowTimestamp();
  await db.categories.add({ id: generateId('CAT'), kind, name: trimmed, parent, isSystem: false, createdAt: now, updatedAt: now });
}

async function ensureSupplier(db: AppDatabase, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  const existing = await db.suppliers.filter((s) => s.name.toLowerCase() === trimmed.toLowerCase()).first();
  if (existing) return;
  const now = nowTimestamp();
  await db.suppliers.add({ id: generateId('SUP'), name: trimmed, phone: '', notes: '', createdAt: now, updatedAt: now });
}

/** Shared create/update/delete for simple entities that own one ledger source. */
abstract class DexieLedgerCrud<T extends { id: string; date: string; createdAt: string; updatedAt: string }, TInput extends object> {
  protected readonly database = inject(DatabaseService);
  protected readonly changes = inject(DataChangeService);
  protected get db(): AppDatabase {
    return this.database.db;
  }
  protected abstract table(): Table<T, string>;
  protected abstract readonly prefix: 'INV' | 'PUR' | 'EXP';
  protected abstract readonly entityName: string;
  protected abstract readonly entityKey: 'investments' | 'purchases' | 'expenses';
  protected abstract ledger(record: T): LedgerLine[];
  /** Hook for extra writes in the same transaction (e.g. learning supplier names). */
  protected async afterWrite(_record: T): Promise<void> {}
  protected extraTables(): Table[] {
    return [];
  }

  async getAll(): Promise<T[]> {
    return (await this.table().toArray()).sort(byDateDesc);
  }

  getById(id: string): Promise<T | undefined> {
    return this.table().get(id);
  }

  async create(input: TInput): Promise<T> {
    const now = nowTimestamp();
    const record = { ...input, id: generateId(this.prefix), createdAt: now, updatedAt: now } as unknown as T;
    await this.db.transaction('rw', [this.table(), this.db.transactions, ...this.extraTables()], async () => {
      await this.table().add(record);
      await syncLedger(this.db, record.id, this.ledger(record));
      await this.afterWrite(record);
    });
    this.changes.notify(this.entityKey, 'transactions', 'categories', 'suppliers');
    return record;
  }

  async update(id: string, input: TInput): Promise<T> {
    let saved!: T;
    await this.db.transaction('rw', [this.table(), this.db.transactions, ...this.extraTables()], async () => {
      const existing = await this.table().get(id);
      if (!existing) throw new NotFoundError(this.entityName, id);
      saved = { ...existing, ...input, id, createdAt: existing.createdAt, updatedAt: nowTimestamp() };
      await this.table().put(saved);
      await syncLedger(this.db, id, this.ledger(saved));
      await this.afterWrite(saved);
    });
    this.changes.notify(this.entityKey, 'transactions', 'categories', 'suppliers');
    return saved;
  }

  async delete(id: string): Promise<void> {
    await this.db.transaction('rw', [this.table(), this.db.transactions], async () => {
      await this.table().delete(id);
      await syncLedger(this.db, id, []);
    });
    this.changes.notify(this.entityKey, 'transactions');
  }
}

@Injectable()
export class DexieInvestmentRepository extends DexieLedgerCrud<Investment, InvestmentInput> implements InvestmentRepository {
  protected readonly prefix = 'INV' as const;
  protected readonly entityName = 'Investment';
  protected readonly entityKey = 'investments' as const;
  protected table() {
    return this.db.investments;
  }
  protected ledger(r: Investment) {
    return ledgerForInvestment(r);
  }
}

@Injectable()
export class DexiePurchaseRepository extends DexieLedgerCrud<Purchase, PurchaseInput> implements PurchaseRepository {
  protected readonly prefix = 'PUR' as const;
  protected readonly entityName = 'Purchase';
  protected readonly entityKey = 'purchases' as const;
  protected table() {
    return this.db.purchases;
  }
  protected ledger(r: Purchase) {
    return ledgerForPurchase(r);
  }
  protected override extraTables(): Table[] {
    return [this.db.categories, this.db.suppliers];
  }
  protected override async afterWrite(r: Purchase): Promise<void> {
    await ensureSupplier(this.db, r.supplierName);
    await ensureCategory(this.db, 'food', r.category);
    await ensureCategory(this.db, 'product', r.productName, r.category);
  }
}

@Injectable()
export class DexieExpenseRepository extends DexieLedgerCrud<Expense, ExpenseInput> implements ExpenseRepository {
  protected readonly prefix = 'EXP' as const;
  protected readonly entityName = 'Expense';
  protected readonly entityKey = 'expenses' as const;
  protected table() {
    return this.db.expenses;
  }
  protected ledger(r: Expense) {
    return ledgerForExpense(r);
  }
  protected override extraTables(): Table[] {
    return [this.db.categories];
  }
  protected override async afterWrite(r: Expense): Promise<void> {
    await ensureCategory(this.db, 'expense', r.category);
  }
}

@Injectable()
export class DexieOrderRepository implements OrderRepository {
  private readonly database = inject(DatabaseService);
  private readonly changes = inject(DataChangeService);
  private get db(): AppDatabase {
    return this.database.db;
  }

  async getAll(): Promise<Order[]> {
    const [headers, items] = await this.db.transaction('r', this.db.orders, this.db.orderItems, () =>
      Promise.all([this.db.orders.toArray(), this.db.orderItems.toArray()]),
    );
    const grouped = new Map<string, OrderItem[]>();
    for (const item of items) {
      const list = grouped.get(item.orderId) ?? [];
      list.push(item);
      grouped.set(item.orderId, list);
    }
    return headers
      .map((h) => ({ ...h, items: (grouped.get(h.id) ?? []).sort((a, b) => a.lineNo - b.lineNo) }))
      .sort(byDateDesc);
  }

  async getById(id: string): Promise<Order | undefined> {
    return this.db.transaction('r', this.db.orders, this.db.orderItems, async () => {
      const header = await this.db.orders.get(id);
      if (!header) return undefined;
      const items = await this.db.orderItems.where('orderId').equals(id).sortBy('lineNo');
      return { ...header, items };
    });
  }

  private buildItems(orderId: string, write: OrderWrite, timestamp: string): OrderItem[] {
    return write.items.map((item, index) => ({
      id: `${orderId}-L${index + 1}`,
      orderId,
      lineNo: index + 1,
      name: item.name.trim(),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      total: item.total,
      createdAt: timestamp,
      updatedAt: timestamp,
    }));
  }

  private headerFrom(write: OrderWrite): Omit<OrderHeader, 'id' | 'createdAt' | 'updatedAt' | 'completedAt'> {
    const { items: _items, ...header } = write;
    return header;
  }

  async create(write: OrderWrite): Promise<Order> {
    const now = nowTimestamp();
    const id = generateId('ORD');
    const header: OrderHeader = {
      ...this.headerFrom(write),
      id,
      completedAt: write.status === 'Completed' ? now : null,
      createdAt: now,
      updatedAt: now,
    };
    const items = this.buildItems(id, write, now);
    await this.db.transaction('rw', this.db.orders, this.db.orderItems, this.db.transactions, async () => {
      await this.db.orders.add(header);
      await this.db.orderItems.bulkAdd(items);
      await syncLedger(this.db, id, ledgerForOrder(header));
    });
    this.changes.notify('orders', 'transactions');
    return { ...header, items };
  }

  async update(id: string, write: OrderWrite): Promise<Order> {
    let saved!: Order;
    await this.db.transaction('rw', this.db.orders, this.db.orderItems, this.db.transactions, async () => {
      const existing = await this.db.orders.get(id);
      if (!existing) throw new NotFoundError('Order', id);
      const now = nowTimestamp();
      const completedAt = write.status === 'Completed' ? existing.completedAt ?? now : null;
      const header: OrderHeader = { ...existing, ...this.headerFrom(write), id, completedAt, createdAt: existing.createdAt, updatedAt: now };
      const items = this.buildItems(id, write, now);
      await this.db.orders.put(header);
      await this.db.orderItems.where('orderId').equals(id).delete();
      await this.db.orderItems.bulkAdd(items);
      await syncLedger(this.db, id, ledgerForOrder(header));
      saved = { ...header, items };
    });
    this.changes.notify('orders', 'transactions');
    return saved;
  }

  async delete(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.orders, this.db.orderItems, this.db.transactions, async () => {
      await this.db.orders.delete(id);
      await this.db.orderItems.where('orderId').equals(id).delete();
      await syncLedger(this.db, id, []);
    });
    this.changes.notify('orders', 'transactions');
  }
}

@Injectable()
export class DexieTransactionRepository implements TransactionRepository {
  private readonly database = inject(DatabaseService);
  private readonly changes = inject(DataChangeService);
  private get db(): AppDatabase {
    return this.database.db;
  }

  async getAll(): Promise<FinancialTransaction[]> {
    return (await this.db.transactions.toArray()).sort(byDateDesc);
  }

  getById(id: string): Promise<FinancialTransaction | undefined> {
    return this.db.transactions.get(id);
  }

  private assertManualType(input: ManualTransactionInput): void {
    if (!MANUAL_TRANSACTION_TYPES.includes(input.type)) {
      throw new Error('Only "Other Income" and "Other Payment" can be entered manually.');
    }
  }

  async createManual(input: ManualTransactionInput): Promise<FinancialTransaction> {
    this.assertManualType(input);
    const now = nowTimestamp();
    const line: FinancialTransaction = { ...ledgerForManual(generateId('TXN'), input), createdAt: now, updatedAt: now };
    await this.db.transactions.add(line);
    this.changes.notify('transactions');
    return line;
  }

  async updateManual(id: string, input: ManualTransactionInput): Promise<FinancialTransaction> {
    this.assertManualType(input);
    let saved!: FinancialTransaction;
    await this.db.transaction('rw', this.db.transactions, async () => {
      const existing = await this.db.transactions.get(id);
      if (!existing) throw new NotFoundError('Transaction', id);
      if (existing.sourceType !== 'manual') {
        throw new Error('This entry is generated from a source record. Edit the source record instead.');
      }
      saved = { ...ledgerForManual(id, input), createdAt: existing.createdAt, updatedAt: nowTimestamp() };
      await this.db.transactions.put(saved);
    });
    this.changes.notify('transactions');
    return saved;
  }

  async deleteManual(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.transactions, async () => {
      const existing = await this.db.transactions.get(id);
      if (existing && existing.sourceType !== 'manual') {
        throw new Error('This entry is generated from a source record. Delete or void the source record instead.');
      }
      await this.db.transactions.delete(id);
    });
    this.changes.notify('transactions');
  }

  async rebuildLedger(): Promise<number> {
    const count = await rebuildLedgerInTransaction(this.db);
    this.changes.notify('transactions');
    return count;
  }
}

/** Deletes every generated ledger line and regenerates it from source records. Manual lines are kept. */
async function rebuildLedgerInTransaction(db: AppDatabase): Promise<number> {
  return db.transaction('rw', [db.transactions, db.investments, db.orders, db.purchases, db.expenses], async () => {
    await db.transactions.filter((t) => t.sourceType !== 'manual').delete();
    const [investments, orders, purchases, expenses] = await Promise.all([
      db.investments.toArray(),
      db.orders.toArray(),
      db.purchases.toArray(),
      db.expenses.toArray(),
    ]);
    const now = nowTimestamp();
    const lines: FinancialTransaction[] = [
      ...investments.flatMap(ledgerForInvestment),
      ...orders.flatMap(ledgerForOrder),
      ...purchases.flatMap(ledgerForPurchase),
      ...expenses.flatMap(ledgerForExpense),
    ].map((l) => ({ ...l, createdAt: now, updatedAt: now }));
    await db.transactions.bulkPut(lines);
    return lines.length;
  });
}

@Injectable()
export class DexieCategoryRepository implements CategoryRepository {
  private readonly database = inject(DatabaseService);
  private readonly changes = inject(DataChangeService);

  async getAll(): Promise<Category[]> {
    return (await this.database.db.categories.toArray()).sort((a, b) => a.name.localeCompare(b.name));
  }

  async create(kind: CategoryKind, name: string, parent: string | null = null): Promise<Category> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Name is required.');
    const db = this.database.db;
    const duplicate = await db.categories
      .where('kind')
      .equals(kind)
      .filter((c) => c.name.toLowerCase() === trimmed.toLowerCase())
      .first();
    if (duplicate) throw new Error(`"${trimmed}" already exists.`);
    const now = nowTimestamp();
    const category: Category = { id: generateId('CAT'), kind, name: trimmed, parent, isSystem: false, createdAt: now, updatedAt: now };
    await db.categories.add(category);
    this.changes.notify('categories');
    return category;
  }

  async delete(id: string): Promise<void> {
    await this.database.db.categories.delete(id);
    this.changes.notify('categories');
  }
}

@Injectable()
export class DexieSupplierRepository implements SupplierRepository {
  private readonly database = inject(DatabaseService);
  private readonly changes = inject(DataChangeService);

  async getAll(): Promise<Supplier[]> {
    return (await this.database.db.suppliers.toArray()).sort((a, b) => a.name.localeCompare(b.name));
  }

  async create(input: Pick<Supplier, 'name' | 'phone' | 'notes'>): Promise<Supplier> {
    const now = nowTimestamp();
    const supplier: Supplier = { id: generateId('SUP'), name: input.name.trim(), phone: input.phone.trim(), notes: input.notes, createdAt: now, updatedAt: now };
    if (!supplier.name) throw new Error('Supplier name is required.');
    await this.database.db.suppliers.add(supplier);
    this.changes.notify('suppliers');
    return supplier;
  }

  async update(id: string, input: Pick<Supplier, 'name' | 'phone' | 'notes'>): Promise<Supplier> {
    const existing = await this.database.db.suppliers.get(id);
    if (!existing) throw new NotFoundError('Supplier', id);
    const saved: Supplier = { ...existing, name: input.name.trim(), phone: input.phone.trim(), notes: input.notes, updatedAt: nowTimestamp() };
    await this.database.db.suppliers.put(saved);
    this.changes.notify('suppliers');
    return saved;
  }

  async delete(id: string): Promise<void> {
    await this.database.db.suppliers.delete(id);
    this.changes.notify('suppliers');
  }
}

@Injectable()
export class DexieSettingsRepository implements SettingsRepository {
  private readonly database = inject(DatabaseService);
  private readonly changes = inject(DataChangeService);

  async get(): Promise<AppSettings> {
    const stored = await this.database.db.settings.get(SETTINGS_ID);
    // Merge with defaults so settings added in later versions always have a value.
    return { ...defaultSettings(nowTimestamp()), ...(stored ?? {}) };
  }

  async save(changes: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.get();
    const saved: AppSettings = { ...current, ...changes, id: SETTINGS_ID, updatedAt: nowTimestamp() };
    await this.database.db.settings.put(saved);
    this.changes.notify('settings');
    return saved;
  }
}

@Injectable()
export class DexieDataManagementRepository implements DataManagementRepository {
  private readonly database = inject(DatabaseService);
  private readonly changes = inject(DataChangeService);
  private get db(): AppDatabase {
    return this.database.db;
  }

  schemaVersion(): number {
    return SCHEMA_VERSION;
  }

  async exportSnapshot(): Promise<DatabaseSnapshot> {
    const db = this.db;
    return db.transaction('r', db.tables, async () => {
      const snapshot = {} as Record<keyof DatabaseSnapshot, unknown[]>;
      for (const name of SNAPSHOT_TABLES) {
        snapshot[name] = await db.table(name).toArray();
      }
      return snapshot as unknown as DatabaseSnapshot;
    });
  }

  async restoreSnapshot(snapshot: DatabaseSnapshot, mode: 'replace' | 'merge'): Promise<void> {
    const db = this.db;
    await db.transaction('rw', db.tables, async () => {
      if (mode === 'replace') {
        for (const table of db.tables) await table.clear();
      }
      for (const name of SNAPSHOT_TABLES) {
        const rows = snapshot[name] as unknown[];
        if (rows?.length) await db.table(name).bulkPut(rows);
      }
      if (!(await db.settings.get(SETTINGS_ID))) await db.settings.add(defaultSettings(nowTimestamp()));
      if ((await db.categories.count()) === 0) await db.categories.bulkAdd(defaultCategories(nowTimestamp()));
      await rebuildLedgerInTransaction(db);
    });
    this.changes.notify();
  }

  async clearAll(): Promise<void> {
    const db = this.db;
    await db.transaction('rw', db.tables, async () => {
      for (const table of db.tables) await table.clear();
      const now = nowTimestamp();
      await db.categories.bulkAdd(defaultCategories(now));
      await db.settings.add(defaultSettings(now));
    });
    this.changes.notify();
  }

  async removeDemoData(): Promise<number> {
    const db = this.db;
    const isDemo = (row: { id: string }) => row.id.includes('-DEMO-');
    const removed = await db.transaction('rw', db.tables, async () => {
      let count = 0;
      count += await db.investments.filter(isDemo).delete();
      count += await db.orders.filter(isDemo).delete();
      count += await db.purchases.filter(isDemo).delete();
      count += await db.expenses.filter(isDemo).delete();
      await db.orderItems.filter(isDemo).delete();
      await db.transactions.filter(isDemo).delete();
      await db.suppliers.filter(isDemo).delete();
      return count;
    });
    this.changes.notify();
    return removed;
  }
}

/** Binds every repository contract to its IndexedDB implementation. */
export function provideDexieRepositories(): EnvironmentProviders {
  const providers: Provider[] = [
    { provide: InvestmentRepository, useClass: DexieInvestmentRepository },
    { provide: OrderRepository, useClass: DexieOrderRepository },
    { provide: PurchaseRepository, useClass: DexiePurchaseRepository },
    { provide: ExpenseRepository, useClass: DexieExpenseRepository },
    { provide: TransactionRepository, useClass: DexieTransactionRepository },
    { provide: CategoryRepository, useClass: DexieCategoryRepository },
    { provide: SupplierRepository, useClass: DexieSupplierRepository },
    { provide: SettingsRepository, useClass: DexieSettingsRepository },
    { provide: DataManagementRepository, useClass: DexieDataManagementRepository },
  ];
  return makeEnvironmentProviders(providers);
}
