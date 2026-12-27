import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { INVESTMENT_TYPES, Investment, RECORD_STATUSES } from '../../core/models';
import { InvestmentRepository } from '../../core/repositories/repositories';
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
import { ENTITY_SLOT, buildCartesianChart, buildDoughnutChart } from '../../shared/utilities/chart.utils';
import { addMonths, resolvePreset, startOfMonth, todayISO, endOfMonth } from '../../shared/utilities/date.utils';
import { EMPTY_LIST_FILTER, ListFilterValue, applyListFilter } from '../../shared/utilities/filter.utils';
import { formatMoney } from '../../shared/utilities/money.utils';

@Component({
  selector: 'app-investment-list',
  standalone: true,
  imports: [
    RouterLink,
    MatButtonModule,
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
      <app-page-header title="Investments" icon="account_balance" subtitle="Capital contributed to the hotel. Tracked separately from revenue and operating expenses.">
        <a mat-flat-button color="primary" routerLink="/investments/new"><mat-icon>add</mat-icon> Add Investment</a>
      </app-page-header>

      <div class="stats-grid">
        <app-stat-card label="Total Investment" [value]="fmt(totals().all)" icon="account_balance" tone="purple" hint="All time"></app-stat-card>
        <app-stat-card label="Today" [value]="fmt(totals().today)" icon="today" tone="secondary"></app-stat-card>
        <app-stat-card label="This Week" [value]="fmt(totals().week)" icon="date_range" tone="secondary"></app-stat-card>
        <app-stat-card label="This Month" [value]="fmt(totals().month)" icon="calendar_month" tone="secondary"></app-stat-card>
        <app-stat-card label="This Year" [value]="fmt(totals().year)" icon="event" tone="secondary"></app-stat-card>
      </div>

      <div class="grid-2 mb-20">
        <div class="card">
          <div class="card-header"><h3>Investment by Type</h3></div>
          <app-chart [config]="typeChart()" [height]="240" [empty]="!breakdown().length" ariaLabel="Investment by type"></app-chart>
          <div class="mt-16"><app-breakdown-table [rows]="breakdown()" labelHeader="Type"></app-breakdown-table></div>
        </div>
        <div class="card">
          <div class="card-header">
            <div>
              <h3>Investment Growth</h3>
              <div class="card-sub">Cumulative capital, last 12 months</div>
            </div>
          </div>
          <app-chart [config]="growthChart()" [height]="320" [empty]="!totals().all" ariaLabel="Cumulative investment growth"></app-chart>
        </div>
      </div>

      <div class="card filter-card">
        <app-list-filter
          searchPlaceholder="Investor, description, ID…"
          categoryLabel="Investment type"
          [categories]="types"
          statusLabel="Record status"
          [statuses]="statuses"
          [statuses2]="[]"
          (filterChange)="filter.set($event)"
        ></app-list-filter>
      </div>

      <div class="card flush">
        <div class="card-header">
          <h3>Investment History</h3>
          <span class="muted">Filtered total: <strong>{{ filteredTotal() | money }}</strong></span>
        </div>
        <app-data-table
          [data]="rows()"
          [columns]="columns"
          [loading]="store.loading()"
          [rowLink]="rowLink"
          emptyIcon="account_balance"
          emptyTitle="No investments yet"
          emptyMessage="Record the initial capital and any additional investment to track the hotel's funding."
          (view)="router.navigate(['/investments', $event.id])"
          (edit)="router.navigate(['/investments', $event.id, 'edit'])"
          (delete)="remove($event)"
        >
          <a empty-actions mat-flat-button color="primary" routerLink="/investments/new"><mat-icon>add</mat-icon> Add Investment</a>
        </app-data-table>
      </div>
    </div>
  `,
})
export class InvestmentListComponent {
  readonly store = inject(FinanceStore);
  readonly router = inject(Router);
  private readonly calc = inject(FinancialCalculationService);
  private readonly repo = inject(InvestmentRepository);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);
  private readonly chartTheme = injectChartTheme();

  readonly types = INVESTMENT_TYPES as string[];
  readonly statuses = RECORD_STATUSES as string[];
  readonly filter = signal<ListFilterValue>(EMPTY_LIST_FILTER);
  readonly rowLink = (r: Investment) => ['/investments', r.id];

  readonly columns: TableColumn<Investment>[] = [
    { key: 'id', label: 'ID', type: 'link', value: (r) => r.id, hideOnMobile: true },
    { key: 'date', label: 'Date', type: 'date', value: (r) => r.date },
    { key: 'investorName', label: 'Investor', value: (r) => r.investorName, sub: (r) => r.description },
    { key: 'type', label: 'Type', value: (r) => r.type, hideOnMobile: true },
    { key: 'paymentMethod', label: 'Method', value: (r) => r.paymentMethod, hideOnMobile: true },
    { key: 'status', label: 'Status', type: 'badge', value: (r) => r.status, hideOnMobile: true },
    { key: 'amount', label: 'Amount', type: 'money', value: (r) => r.amount, cellClass: (r) => (r.status === 'Void' ? 'muted' : '') },
  ];

  readonly rows = computed(() =>
    applyListFilter(
      this.store.investments(),
      this.filter(),
      {
        date: (r) => r.date,
        amount: (r) => r.amount,
        category: (r) => r.type,
        status: (r) => r.status,
        search: (r) => [r.id, r.investorName, r.description, r.notes, r.type, r.paymentMethod],
      },
      this.store.settings().financialYearStartMonth,
    ),
  );

  readonly filteredTotal = computed(() => this.calc.totalInvestment(this.rows()));

  readonly totals = computed(() => {
    const list = this.store.investments();
    const r = (p: 'today' | 'this-week' | 'this-month' | 'this-year') => this.calc.totalInvestment(list, resolvePreset(p));
    return { all: this.calc.totalInvestment(list), today: r('today'), week: r('this-week'), month: r('this-month'), year: r('this-year') };
  });

  readonly breakdown = computed(() => this.calc.investmentBreakdown(this.store.investments()));

  readonly typeChart = computed(() => {
    const rows = this.breakdown();
    return buildDoughnutChart(
      rows.map((r) => r.label),
      rows.map((r) => r.amount),
      this.chartTheme(),
    );
  });

  readonly growthChart = computed(() => {
    const today = todayISO();
    const range = { start: addMonths(startOfMonth(today), -11), end: endOfMonth(today) };
    const points = this.calc.investmentGrowth(this.store.investments(), range, 'month');
    return buildCartesianChart(
      points.map((p) => p.label),
      [{ label: 'Cumulative investment', data: points.map((p) => p.cumulative), slot: ENTITY_SLOT.investment, type: 'line', fill: true }],
      this.chartTheme(),
      { type: 'line' },
    );
  });

  fmt(paise: number): string {
    return formatMoney(paise, { currency: this.store.settings().currency });
  }

  async remove(row: Investment): Promise<void> {
    if (!(await this.confirm.confirmDelete(`investment ${row.id}`, `${this.fmt(row.amount)} from ${row.investorName} will be removed and all totals recalculated. This cannot be undone.`))) return;
    try {
      await this.repo.delete(row.id);
      this.notify.success('Investment deleted.');
    } catch (err) {
      this.notify.error('Could not delete the investment.', err);
    }
  }
}
