import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Expense, SETTLEMENT_STATUSES } from '../../core/models';
import { ExpenseRepository } from '../../core/repositories/repositories';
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
import { addMonths, endOfMonth, resolvePreset, startOfMonth, todayISO } from '../../shared/utilities/date.utils';
import { EMPTY_LIST_FILTER, ListFilterValue, applyListFilter } from '../../shared/utilities/filter.utils';
import { formatMoney } from '../../shared/utilities/money.utils';

@Component({
  selector: 'app-expense-list',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, PageHeaderComponent, StatCardComponent, ListFilterComponent, DataTableComponent, ChartComponent, BreakdownTableComponent, MoneyPipe],
  template: `
    <div class="page">
      <app-page-header title="Other Expenses" icon="payments" subtitle="Operational expenses: utilities, salaries, rent, maintenance and more.">
        <a mat-flat-button color="primary" routerLink="/expenses/new"><mat-icon>add</mat-icon> Add Expense</a>
      </app-page-header>

      <div class="stats-grid">
        <app-stat-card label="Total Operational Expenses" [value]="fmt(totals().all)" icon="payments" tone="danger" hint="All time (excl. food)"></app-stat-card>
        <app-stat-card label="Today" [value]="fmt(totals().today)" icon="today" tone="neutral"></app-stat-card>
        <app-stat-card label="This Week" [value]="fmt(totals().week)" icon="date_range" tone="neutral"></app-stat-card>
        <app-stat-card label="This Month" [value]="fmt(totals().month)" icon="calendar_month" tone="neutral"></app-stat-card>
        <app-stat-card label="This Year" [value]="fmt(totals().year)" icon="event" tone="neutral"></app-stat-card>
        <app-stat-card label="Unpaid Bills" [value]="fmt(totals().payable)" icon="pending" tone="warning" hint="Outstanding balance"></app-stat-card>
      </div>

      <div class="grid-2 mb-20">
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Monthly Expenses</h3>
              <div class="card-sub">Last 12 months</div>
            </div>
          </div>
          <app-chart [config]="monthlyChart()" [height]="300" [empty]="!totals().all" ariaLabel="Monthly other expenses"></app-chart>
        </div>
        <div class="card">
          <div class="card-header"><h3>By Category <span class="muted small">(matches filters)</span></h3></div>
          <app-chart [config]="categoryChart()" [height]="220" [empty]="!breakdown().length" ariaLabel="Expenses by category"></app-chart>
          <div class="mt-16 breakdown-scroll"><app-breakdown-table [rows]="breakdown()"></app-breakdown-table></div>
        </div>
      </div>

      <div class="card filter-card">
        <app-list-filter
          searchPlaceholder="Title, payee, category, ID…"
          [categories]="store.expenseCategories()"
          statusLabel="Payment status"
          [statuses]="settlementStatuses"
          (filterChange)="filter.set($event)"
        ></app-list-filter>
      </div>

      <div class="card flush">
        <div class="card-header">
          <h3>Expense History</h3>
          <span class="muted">Filtered total: <strong>{{ filteredTotal() | money }}</strong></span>
        </div>
        <app-data-table
          [data]="rows()"
          [columns]="columns"
          [loading]="store.loading()"
          [rowLink]="rowLink"
          emptyIcon="payments"
          emptyTitle="No expenses found"
          emptyMessage="Record electricity, rent, salaries and other operating costs."
          (view)="router.navigate(['/expenses', $event.id])"
          (edit)="router.navigate(['/expenses', $event.id, 'edit'])"
          (delete)="remove($event)"
        >
          <a empty-actions mat-flat-button color="primary" routerLink="/expenses/new"><mat-icon>add</mat-icon> Add Expense</a>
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
export class ExpenseListComponent {
  readonly store = inject(FinanceStore);
  readonly router = inject(Router);
  private readonly calc = inject(FinancialCalculationService);
  private readonly repo = inject(ExpenseRepository);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);
  private readonly chartTheme = injectChartTheme();

  readonly settlementStatuses = SETTLEMENT_STATUSES as string[];
  readonly filter = signal<ListFilterValue>(EMPTY_LIST_FILTER);
  readonly rowLink = (r: Expense) => ['/expenses', r.id];

  readonly columns: TableColumn<Expense>[] = [
    { key: 'id', label: 'ID', type: 'link', value: (r) => r.id, hideOnMobile: true },
    { key: 'date', label: 'Date', type: 'date', value: (r) => r.date },
    { key: 'title', label: 'Expense', value: (r) => r.title, sub: (r) => r.payee },
    { key: 'category', label: 'Category', value: (r) => r.category, hideOnMobile: true },
    { key: 'paymentMethod', label: 'Method', value: (r) => r.paymentMethod, hideOnMobile: true },
    { key: 'paymentStatus', label: 'Payment', type: 'badge', value: (r) => (r.status === 'Void' ? 'Void' : r.paymentStatus), hideOnMobile: true },
    { key: 'amount', label: 'Amount', type: 'money', value: (r) => r.amount, cellClass: (r) => (r.status === 'Void' ? 'muted' : '') },
  ];

  readonly rows = computed(() =>
    applyListFilter(
      this.store.expenses(),
      this.filter(),
      {
        date: (r) => r.date,
        amount: (r) => r.amount,
        category: (r) => r.category,
        status: (r) => r.paymentStatus,
        search: (r) => [r.id, r.title, r.payee, r.category, r.description, r.notes],
      },
      this.store.settings().financialYearStartMonth,
    ),
  );

  readonly filteredTotal = computed(() => this.calc.totalOtherExpenses(this.rows()));
  readonly breakdown = computed(() => this.calc.expenseBreakdown(this.rows()));

  readonly totals = computed(() => {
    const list = this.store.expenses();
    const r = (p: 'today' | 'this-week' | 'this-month' | 'this-year') => this.calc.totalOtherExpenses(list, resolvePreset(p));
    return {
      all: this.calc.totalOtherExpenses(list),
      today: r('today'),
      week: r('this-week'),
      month: r('this-month'),
      year: r('this-year'),
      payable: this.calc.payables([], list),
    };
  });

  readonly monthlyChart = computed(() => {
    const today = todayISO();
    const range = { start: addMonths(startOfMonth(today), -11), end: endOfMonth(today) };
    const points = this.calc.trend({ ...this.store.dataset(), purchases: [] }, range, 'month');
    return buildCartesianChart(
      points.map((p) => p.label),
      [{ label: 'Other expenses', data: points.map((p) => p.otherExpenses), slot: ENTITY_SLOT.other }],
      this.chartTheme(),
    );
  });

  readonly categoryChart = computed(() => {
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

  async remove(row: Expense): Promise<void> {
    if (!(await this.confirm.confirmDelete(`expense ${row.id}`, `"${row.title}" (${this.fmt(row.amount)}) will be removed and expense totals recalculated.`))) return;
    try {
      await this.repo.delete(row.id);
      this.notify.success('Expense deleted.');
    } catch (err) {
      this.notify.error('Could not delete the expense.', err);
    }
  }
}
