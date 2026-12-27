import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { Purchase, SETTLEMENT_STATUSES } from '../../core/models';
import { PurchaseRepository } from '../../core/repositories/repositories';
import { injectChartTheme } from '../../core/services/chart-theme';
import { ConfirmService } from '../../core/services/confirm.service';
import { FinanceStore } from '../../core/services/finance-store.service';
import { FinancialCalculationService } from '../../core/services/financial-calculation.service';
import { NotificationService } from '../../core/services/notification.service';
import { BreakdownTableComponent } from '../../shared/components/breakdown-table/breakdown-table.component';
import { ChartComponent } from '../../shared/components/chart/chart.component';
import { DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { ListFilterComponent } from '../../shared/components/list-filter/list-filter.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ENTITY_SLOT, buildCartesianChart, buildDoughnutChart, foldBreakdown } from '../../shared/utilities/chart.utils';
import { addDays, resolvePreset, todayISO } from '../../shared/utilities/date.utils';
import { EMPTY_LIST_FILTER, ListFilterValue, applyListFilter } from '../../shared/utilities/filter.utils';
import { formatMoney } from '../../shared/utilities/money.utils';

type BreakdownBy = 'category' | 'productName' | 'supplierName';

@Component({
  selector: 'app-purchase-list',
  standalone: true,
  imports: [
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    PageHeaderComponent,
    StatCardComponent,
    ListFilterComponent,
    DataTableComponent,
    ChartComponent,
    BreakdownTableComponent,
    MoneyPipe,
  ],
  template: `
    <div class="page">
      <app-page-header title="Food Purchases" icon="shopping_basket" subtitle="Kitchen raw materials. Counted as Food Expenses — separate from other operational expenses.">
        <a mat-flat-button color="primary" routerLink="/purchases/new"><mat-icon>add</mat-icon> Add Purchase</a>
      </app-page-header>

      <div class="stats-grid">
        <app-stat-card label="Total Food Expenditure" [value]="fmt(totals().all)" icon="shopping_basket" tone="warning" hint="All time"></app-stat-card>
        <app-stat-card label="Today" [value]="fmt(totals().today)" icon="today" tone="neutral"></app-stat-card>
        <app-stat-card label="This Week" [value]="fmt(totals().week)" icon="date_range" tone="neutral"></app-stat-card>
        <app-stat-card label="This Month" [value]="fmt(totals().month)" icon="calendar_month" tone="neutral"></app-stat-card>
        <app-stat-card label="This Year" [value]="fmt(totals().year)" icon="event" tone="neutral"></app-stat-card>
        <app-stat-card label="Unpaid to Suppliers" [value]="fmt(totals().payable)" icon="pending" tone="danger" hint="Outstanding balance"></app-stat-card>
      </div>

      <div class="grid-2 mb-20">
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Daily Food Purchases</h3>
              <div class="card-sub">Last 30 days</div>
            </div>
          </div>
          <app-chart [config]="dailyChart()" [height]="300" [empty]="!totals().all" ariaLabel="Daily food purchases"></app-chart>
        </div>
        <div class="card">
          <div class="card-header">
            <h3>Breakdown <span class="muted small">(matches filters)</span></h3>
            <mat-button-toggle-group [value]="by()" (change)="by.set($event.value)" hideSingleSelectionIndicator>
              <mat-button-toggle value="category">Category</mat-button-toggle>
              <mat-button-toggle value="productName">Product</mat-button-toggle>
              <mat-button-toggle value="supplierName">Supplier</mat-button-toggle>
            </mat-button-toggle-group>
          </div>
          <app-chart [config]="breakdownChart()" [height]="220" [empty]="!breakdown().length" ariaLabel="Purchase breakdown"></app-chart>
          <div class="mt-16 breakdown-scroll">
            <app-breakdown-table [rows]="breakdown()" [labelHeader]="byLabel()"></app-breakdown-table>
          </div>
        </div>
      </div>

      <div class="card filter-card">
        <app-list-filter
          searchPlaceholder="Product, supplier, invoice, ID…"
          categoryLabel="Category"
          [categories]="store.foodCategories()"
          statusLabel="Supplier"
          [statuses]="store.supplierNames()"
          status2Label="Payment status"
          [statuses2]="settlementStatuses"
          (filterChange)="filter.set($event)"
        ></app-list-filter>
      </div>

      <div class="card flush">
        <div class="card-header">
          <h3>Purchase History</h3>
          <span class="muted">Filtered total: <strong>{{ filteredTotal() | money }}</strong></span>
        </div>
        <app-data-table
          [data]="rows()"
          [columns]="columns"
          [loading]="store.loading()"
          [rowLink]="rowLink"
          emptyIcon="shopping_basket"
          emptyTitle="No purchases found"
          emptyMessage="Record kitchen material purchases to track food costs."
          (view)="router.navigate(['/purchases', $event.id])"
          (edit)="router.navigate(['/purchases', $event.id, 'edit'])"
          (delete)="remove($event)"
        >
          <a empty-actions mat-flat-button color="primary" routerLink="/purchases/new"><mat-icon>add</mat-icon> Add Purchase</a>
        </app-data-table>
      </div>
    </div>
  `,
  styles: [
    `
      .small {
        font-size: 0.76rem;
        font-weight: 400;
      }
      .breakdown-scroll {
        max-height: 300px;
        overflow-y: auto;
      }
    `,
  ],
})
export class PurchaseListComponent {
  readonly store = inject(FinanceStore);
  readonly router = inject(Router);
  private readonly calc = inject(FinancialCalculationService);
  private readonly repo = inject(PurchaseRepository);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);
  private readonly chartTheme = injectChartTheme();

  readonly settlementStatuses = SETTLEMENT_STATUSES as string[];
  readonly filter = signal<ListFilterValue>(EMPTY_LIST_FILTER);
  readonly by = signal<BreakdownBy>('category');
  readonly byLabel = computed(() => ({ category: 'Category', productName: 'Product', supplierName: 'Supplier' })[this.by()]);
  readonly rowLink = (r: Purchase) => ['/purchases', r.id];

  readonly columns: TableColumn<Purchase>[] = [
    { key: 'id', label: 'ID', type: 'link', value: (r) => r.id, hideOnMobile: true },
    { key: 'date', label: 'Date', type: 'date', value: (r) => r.date },
    { key: 'productName', label: 'Product', value: (r) => r.productName, sub: (r) => `${r.quantity} ${r.unit} × ${this.fmt(r.unitPrice)}` },
    { key: 'category', label: 'Category', value: (r) => r.category, hideOnMobile: true },
    { key: 'supplierName', label: 'Supplier', value: (r) => r.supplierName || '—', sub: (r) => (r.invoiceNumber ? `Inv. ${r.invoiceNumber}` : ''), hideOnMobile: true },
    { key: 'paymentStatus', label: 'Payment', type: 'badge', value: (r) => (r.status === 'Void' ? 'Void' : r.paymentStatus), hideOnMobile: true },
    { key: 'totalAmount', label: 'Total', type: 'money', value: (r) => r.totalAmount, cellClass: (r) => (r.status === 'Void' ? 'muted' : '') },
  ];

  readonly rows = computed(() =>
    applyListFilter(
      this.store.purchases(),
      this.filter(),
      {
        date: (r) => r.date,
        amount: (r) => r.totalAmount,
        category: (r) => r.category,
        status: (r) => r.supplierName,
        status2: (r) => r.paymentStatus,
        search: (r) => [r.id, r.productName, r.supplierName, r.invoiceNumber, r.category, r.description, r.notes],
      },
      this.store.settings().financialYearStartMonth,
    ),
  );

  readonly filteredTotal = computed(() => this.calc.totalFoodExpenses(this.rows()));
  readonly breakdown = computed(() => this.calc.foodBreakdown(this.rows(), this.by()));

  readonly totals = computed(() => {
    const list = this.store.purchases();
    const r = (p: 'today' | 'this-week' | 'this-month' | 'this-year') => this.calc.totalFoodExpenses(list, resolvePreset(p));
    return {
      all: this.calc.totalFoodExpenses(list),
      today: r('today'),
      week: r('this-week'),
      month: r('this-month'),
      year: r('this-year'),
      payable: this.calc.payables(list, []),
    };
  });

  readonly dailyChart = computed(() => {
    const today = todayISO();
    const points = this.calc.trend({ ...this.store.dataset(), expenses: [] }, { start: addDays(today, -29), end: today }, 'day');
    return buildCartesianChart(
      points.map((p) => p.label),
      [{ label: 'Food purchases', data: points.map((p) => p.foodExpenses), slot: ENTITY_SLOT.food }],
      this.chartTheme(),
    );
  });

  readonly breakdownChart = computed(() => {
    const rows = foldBreakdown(this.breakdown());
    return buildDoughnutChart(
      rows.map((r) => r.label),
      rows.map((r) => r.amount),
      this.chartTheme(),
    );
  });

  fmt(paise: number): string {
    return formatMoney(paise, { currency: this.store.settings().currency });
  }

  async remove(row: Purchase): Promise<void> {
    if (!(await this.confirm.confirmDelete(`purchase ${row.id}`, `${row.productName} (${this.fmt(row.totalAmount)}) will be removed and food expenses recalculated.`))) return;
    try {
      await this.repo.delete(row.id);
      this.notify.success('Purchase deleted.');
    } catch (err) {
      this.notify.error('Could not delete the purchase.', err);
    }
  }
}
