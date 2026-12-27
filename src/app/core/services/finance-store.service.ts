import { Injectable, NgZone, computed, inject, signal } from '@angular/core';
import { bufferTime, filter } from 'rxjs';
import {
  AppSettings,
  Category,
  DEFAULT_SETTINGS,
  Expense,
  FinancialDataset,
  FinancialTransaction,
  Investment,
  Order,
  Purchase,
  Supplier,
  revenueRulesFrom,
} from '../models';
import {
  CategoryRepository,
  ExpenseRepository,
  InvestmentRepository,
  OrderRepository,
  PurchaseRepository,
  SettingsRepository,
  SupplierRepository,
  TransactionRepository,
} from '../repositories/repositories';
import { DatabaseService } from '../database/database.service';
import { ALL_ENTITIES, DataChangeService, DataEntity } from './data-change.service';

/**
 * Central reactive state (Angular signals).
 *
 * Holds the records loaded from the repositories. Whenever a repository
 * commits a write it notifies DataChangeService; the store reloads the
 * affected collections, and every computed() view (dashboard cards, charts,
 * reports, lists) updates automatically. Nothing caches financial totals:
 * they are always derived from these records by FinancialCalculationService.
 */
@Injectable({ providedIn: 'root' })
export class FinanceStore {
  private readonly zone = inject(NgZone);
  private readonly investmentRepo = inject(InvestmentRepository);
  private readonly orderRepo = inject(OrderRepository);
  private readonly purchaseRepo = inject(PurchaseRepository);
  private readonly expenseRepo = inject(ExpenseRepository);
  private readonly transactionRepo = inject(TransactionRepository);
  private readonly categoryRepo = inject(CategoryRepository);
  private readonly supplierRepo = inject(SupplierRepository);
  private readonly settingsRepo = inject(SettingsRepository);

  readonly investments = signal<Investment[]>([]);
  readonly orders = signal<Order[]>([]);
  readonly purchases = signal<Purchase[]>([]);
  readonly expenses = signal<Expense[]>([]);
  readonly transactions = signal<FinancialTransaction[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly suppliers = signal<Supplier[]>([]);
  readonly settings = signal<AppSettings>(DEFAULT_SETTINGS);

  readonly loading = signal(true);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);

  readonly dataset = computed<FinancialDataset>(() => ({
    investments: this.investments(),
    orders: this.orders(),
    purchases: this.purchases(),
    expenses: this.expenses(),
    transactions: this.transactions(),
  }));

  readonly revenueRules = computed(() => revenueRulesFrom(this.settings()));

  readonly foodCategories = computed(() => this.categoryNames('food'));
  readonly expenseCategories = computed(() => this.categoryNames('expense'));
  readonly productNames = computed(() => {
    const names = new Set(this.categories().filter((c) => c.kind === 'product').map((c) => c.name));
    this.purchases().forEach((p) => names.add(p.productName));
    return [...names].sort((a, b) => a.localeCompare(b));
  });
  readonly supplierNames = computed(() => this.suppliers().map((s) => s.name));
  readonly hasAnyData = computed(
    () => this.investments().length + this.orders().length + this.purchases().length + this.expenses().length + this.transactions().length > 0,
  );

  constructor() {
    inject(DataChangeService)
      .changes$.pipe(
        bufferTime(25),
        filter((batches) => batches.length > 0),
      )
      .subscribe((batches) => {
        const entities = new Set(batches.flat());
        void this.reload([...entities]);
      });
  }

  private categoryNames(kind: 'food' | 'expense'): string[] {
    return this.categories()
      .filter((c) => c.kind === kind)
      .map((c) => c.name);
  }

  /** Initial load, called once at startup. */
  init(): Promise<void> {
    return this.reload(ALL_ENTITIES);
  }

  async reload(entities: DataEntity[] = ALL_ENTITIES): Promise<void> {
    const loaders: Record<DataEntity, () => Promise<void>> = {
      investments: async () => this.set(this.investments, await this.investmentRepo.getAll()),
      orders: async () => this.set(this.orders, await this.orderRepo.getAll()),
      purchases: async () => this.set(this.purchases, await this.purchaseRepo.getAll()),
      expenses: async () => this.set(this.expenses, await this.expenseRepo.getAll()),
      transactions: async () => this.set(this.transactions, await this.transactionRepo.getAll()),
      categories: async () => this.set(this.categories, await this.categoryRepo.getAll()),
      suppliers: async () => this.set(this.suppliers, await this.supplierRepo.getAll()),
      settings: async () => this.set(this.settings, await this.settingsRepo.get()),
    };
    try {
      await Promise.all(entities.map((e) => loaders[e]()));
      this.zone.run(() => {
        this.error.set(null);
        this.loaded.set(true);
      });
    } catch (err) {
      console.error('Failed to load data', err);
      this.zone.run(() => this.error.set(DatabaseService.describeError(err)));
    } finally {
      this.zone.run(() => this.loading.set(false));
    }
  }

  /** IndexedDB callbacks can resolve outside Angular's zone; re-enter it so views refresh. */
  private set<T>(target: { set(value: T): void }, value: T): void {
    this.zone.run(() => target.set(value));
  }
}
