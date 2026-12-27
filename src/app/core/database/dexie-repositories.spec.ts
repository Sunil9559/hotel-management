import { TestBed } from '@angular/core/testing';
import Dexie from 'dexie';
import { InvestmentInput, OrderDraft, PurchaseInput } from '../models';
import {
  DataManagementRepository,
  ExpenseRepository,
  InvestmentRepository,
  PurchaseRepository,
  SupplierRepository,
  TransactionRepository,
} from '../repositories/repositories';
import { DemoDataService } from '../services/demo-data.service';
import { FinanceStore } from '../services/finance-store.service';
import { FinancialCalculationService } from '../services/financial-calculation.service';
import { OrderService, ValidationError } from '../services/order.service';
import { BackupService } from '../services/backup.service';
import { validateBackup } from '../services/backup-validator';
import { DATABASE_NAME_TOKEN, DatabaseService } from './database.service';
import { provideDexieRepositories } from './dexie-repositories';
import { AppDatabase, SCHEMA_VERSION } from './app-database';

/**
 * Functional tests against a real IndexedDB (headless Chrome).
 * Each test uses its own throwaway database.
 */
describe('IndexedDB repositories (functional)', () => {
  let dbName: string;

  const investment = (amount: number, extra: Partial<InvestmentInput> = {}): InvestmentInput => ({
    date: '2026-03-01',
    investorName: 'Owner',
    type: 'Initial Investment',
    amount,
    paymentMethod: 'Bank Transfer',
    description: '',
    notes: '',
    status: 'Active',
    ...extra,
  });

  const purchase = (extra: Partial<PurchaseInput> = {}): PurchaseInput => ({
    date: '2026-03-02',
    supplierName: 'Fresh Mandi',
    productName: 'Onion',
    category: 'Vegetables',
    quantity: 10,
    unit: 'KG',
    unitPrice: 3000,
    totalAmount: 30000,
    amountPaid: 30000,
    paymentMethod: 'Cash',
    paymentStatus: 'Paid',
    invoiceNumber: '',
    description: '',
    notes: '',
    status: 'Active',
    ...extra,
  });

  const orderDraft = (extra: Partial<OrderDraft> = {}): OrderDraft => ({
    date: '2026-03-03',
    customerName: 'Asha',
    customerPhone: '',
    items: [
      { name: 'Dosa', quantity: 2, unitPrice: 9000 },
      { name: 'Tea', quantity: 2, unitPrice: 2500 },
    ],
    discount: 0,
    taxPercent: 5,
    amountPaid: 24150,
    refundAmount: 0,
    paymentMethod: 'UPI',
    paymentStatus: 'Paid',
    status: 'Completed',
    notes: '',
    ...extra,
  });

  beforeEach(() => {
    dbName = `HFP-test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    TestBed.configureTestingModule({
      providers: [provideDexieRepositories(), { provide: DATABASE_NAME_TOKEN, useValue: dbName }],
    });
  });

  afterEach(async () => {
    TestBed.inject(DatabaseService).db.close();
    await Dexie.delete(dbName);
  });

  it('seeds default categories and settings on first open', async () => {
    const db = TestBed.inject(DatabaseService).db;
    expect(await db.categories.where('kind').equals('food').count()).toBe(14);
    expect(await db.categories.where('kind').equals('expense').count()).toBe(13);
    expect((await db.settings.get('app'))?.currency).toBe('INR');
  });

  it('investment CRUD keeps its ledger line in sync', async () => {
    const repo = TestBed.inject(InvestmentRepository);
    const ledger = TestBed.inject(TransactionRepository);

    const created = await repo.create(investment(10_000_000));
    expect((await ledger.getAll()).map((t) => [t.sourceId, t.debit])).toEqual([[created.id, 10_000_000]]);

    await repo.update(created.id, investment(12_000_000));
    expect((await ledger.getAll()).map((t) => t.debit)).toEqual([12_000_000]);
    expect((await repo.getById(created.id))?.createdAt).toBe(created.createdAt);

    await repo.update(created.id, investment(12_000_000, { status: 'Void' }));
    expect(await ledger.getAll()).toEqual([]);

    await repo.delete(created.id);
    expect(await repo.getAll()).toEqual([]);
  });

  it('orders store items separately and replace them on update', async () => {
    const orders = TestBed.inject(OrderService);
    const db = TestBed.inject(DatabaseService).db;
    const ledger = TestBed.inject(TransactionRepository);

    const order = await orders.create(orderDraft());
    expect(order.subtotal).toBe(23000);
    expect(order.taxAmount).toBe(1150);
    expect(order.total).toBe(24150);
    expect(order.completedAt).not.toBeNull();
    expect(await db.orderItems.where('orderId').equals(order.id).count()).toBe(2);

    const updated = await orders.update(order.id, orderDraft({ items: [{ name: 'Thali', quantity: 1, unitPrice: 16000 }], amountPaid: 16800 }));
    expect(updated.total).toBe(16800);
    expect(updated.completedAt).toBe(order.completedAt);
    expect(await db.orderItems.where('orderId').equals(order.id).count()).toBe(1);
    expect((await ledger.getAll()).map((t) => t.credit)).toEqual([16800]);

    await orders.refundInFull(updated);
    expect((await ledger.getAll()).map((t) => t.type).sort()).toEqual(['Refund', 'Sale']);

    await orders.delete(order.id);
    expect(await db.orderItems.count()).toBe(0);
    expect(await ledger.getAll()).toEqual([]);
  });

  it('rejects inconsistent orders', async () => {
    const orders = TestBed.inject(OrderService);
    await expectAsync(orders.create(orderDraft({ discount: 999_999 }))).toBeRejectedWithError(ValidationError);
    await expectAsync(orders.create(orderDraft({ items: [] }))).toBeRejectedWithError(ValidationError);
    await expectAsync(orders.create(orderDraft({ paymentStatus: 'Paid', amountPaid: 100 }))).toBeRejectedWithError(ValidationError);
    await expectAsync(orders.create(orderDraft({ paymentStatus: 'Unpaid', amountPaid: 100 }))).toBeRejectedWithError(ValidationError);
  });

  it('purchases learn suppliers and products', async () => {
    const repo = TestBed.inject(PurchaseRepository);
    await repo.create(purchase());
    await repo.create(purchase({ supplierName: 'fresh mandi', productName: 'Saffron', category: 'Exotic Spices' }));
    const suppliers = await TestBed.inject(SupplierRepository).getAll();
    expect(suppliers.map((s) => s.name)).toEqual(['Fresh Mandi']);
    const db = TestBed.inject(DatabaseService).db;
    expect(await db.categories.where({ kind: 'food', name: 'Exotic Spices' }).count()).toBe(1);
    expect(await db.categories.where({ kind: 'product', name: 'Saffron' }).count()).toBe(1);
  });

  it('manual ledger entries cannot overwrite generated ones', async () => {
    const ledger = TestBed.inject(TransactionRepository);
    const inv = await TestBed.inject(InvestmentRepository).create(investment(100));
    await expectAsync(ledger.deleteManual(`TXN-${inv.id}`)).toBeRejected();
    const manual = await ledger.createManual({ date: '2026-03-01', type: 'Other Income', amount: 500, description: 'Scrap sale', paymentMethod: 'Cash', notes: '' });
    expect(manual.credit).toBe(500);
    await ledger.deleteManual(manual.id);
    expect((await ledger.getAll()).length).toBe(1);
  });

  it('store totals are recalculated after every write (spec scenario)', async () => {
    const store = TestBed.inject(FinanceStore);
    const calc = TestBed.inject(FinancialCalculationService);
    await TestBed.inject(InvestmentRepository).create(investment(10_000_000));
    await TestBed.inject(InvestmentRepository).create(investment(2_000_000, { type: 'Additional Capital' }));
    await TestBed.inject(OrderService).create(orderDraft({ items: [{ name: 'Banquet', quantity: 1, unitPrice: 5_000_000 }], taxPercent: 0, amountPaid: 5_000_000 }));
    await TestBed.inject(PurchaseRepository).create(purchase({ quantity: 1, unitPrice: 1_500_000, totalAmount: 1_500_000, amountPaid: 1_500_000 }));
    const expenseRepo = TestBed.inject(ExpenseRepository);
    await expenseRepo.create({
      date: '2026-03-04',
      category: 'Rent',
      title: 'Rent',
      amount: 500_000,
      amountPaid: 500_000,
      paymentMethod: 'Cash',
      paymentStatus: 'Paid',
      payee: '',
      description: '',
      notes: '',
      status: 'Active',
    });
    await store.reload();
    const s = calc.summarize(store.dataset(), null, store.revenueRules());
    expect(s.totalInvestment).toBe(12_000_000);
    expect(s.totalRevenue).toBe(5_000_000);
    expect(s.operatingExpenses).toBe(2_000_000);
    expect(s.netProfit).toBe(3_000_000);
    expect(s.profitMargin).toBe(60);
    expect(calc.investmentRecovery(store.transactions())).toEqual({ invested: 12_000_000, recovered: 3_000_000, remaining: 9_000_000, percent: 25 });
  });

  it('backup → clear → restore round-trips every record', async () => {
    const backup = TestBed.inject(BackupService);
    const data = TestBed.inject(DataManagementRepository);
    await TestBed.inject(InvestmentRepository).create(investment(100));
    await TestBed.inject(OrderService).create(orderDraft());
    await TestBed.inject(PurchaseRepository).create(purchase());

    const file = await backup.createBackup();
    const validation = validateBackup(JSON.parse(JSON.stringify(file)), data.schemaVersion());
    expect(validation.ok).toBeTrue();

    await data.clearAll();
    expect((await data.exportSnapshot()).orders.length).toBe(0);

    await data.restoreSnapshot(validation.file!.data, 'replace');
    const restored = await data.exportSnapshot();
    expect(restored.investments.length).toBe(1);
    expect(restored.orders.length).toBe(1);
    expect(restored.orderItems.length).toBe(2);
    expect(restored.purchases.length).toBe(1);
    expect(restored.transactions.length).toBe(file.data.transactions.length);
  });

  it('demo data can be loaded and removed without touching real records', async () => {
    const data = TestBed.inject(DataManagementRepository);
    const real = await TestBed.inject(InvestmentRepository).create(investment(100));
    await TestBed.inject(DemoDataService).load(45);
    const loaded = await data.exportSnapshot();
    expect(loaded.orders.length).toBeGreaterThan(50);
    expect(loaded.transactions.length).toBeGreaterThan(loaded.orders.length);

    await data.removeDemoData();
    const after = await data.exportSnapshot();
    expect(after.investments.map((i) => i.id)).toEqual([real.id]);
    expect(after.orders.length).toBe(0);
    expect(after.orderItems.length).toBe(0);
    expect(after.transactions.length).toBe(1);
  });

  it('v2 migration turns existing investment ledger lines into cash out', async () => {
    const name = `${dbName}-migration`;
    const v1 = new Dexie(name);
    v1.version(1).stores({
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
    await v1.table('transactions').bulkPut([
      { id: 'TXN-INV-1', date: '2026-03-01', type: 'Investment', sourceType: 'investment', sourceId: 'INV-1', credit: 100_000, debit: 0, settledAmount: 100_000 },
      { id: 'TXN-ORD-1-SALE', date: '2026-03-01', type: 'Sale', sourceType: 'order', sourceId: 'ORD-1', credit: 5_000, debit: 0, settledAmount: 5_000 },
    ]);
    v1.close();

    const upgraded = new AppDatabase(name);
    try {
      const inv = await upgraded.transactions.get('TXN-INV-1');
      const sale = await upgraded.transactions.get('TXN-ORD-1-SALE');
      expect([inv?.credit, inv?.debit]).toEqual([0, 100_000]);
      expect([sale?.credit, sale?.debit]).toEqual([5_000, 0]);
      expect(upgraded.verno).toBe(SCHEMA_VERSION);
    } finally {
      upgraded.close();
      await Dexie.delete(name);
    }
  });
});
