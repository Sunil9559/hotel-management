import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { BreakdownRow, Order } from '../../core/models';
import { injectChartTheme } from '../../core/services/chart-theme';
import { FinanceStore } from '../../core/services/finance-store.service';
import { FinancialCalculationService } from '../../core/services/financial-calculation.service';
import { BreakdownTableComponent } from '../../shared/components/breakdown-table/breakdown-table.component';
import { ChartComponent } from '../../shared/components/chart/chart.component';
import { DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { PeriodSelection, PeriodSelectorComponent, rangeForSelection } from '../../shared/components/period-selector/period-selector.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { ENTITY_SLOT, buildCartesianChart, buildDoughnutChart } from '../../shared/utilities/chart.utils';
import { DateRange, daysBetween, describeRange, isInRange, resolvePreset, todayISO } from '../../shared/utilities/date.utils';
import { formatMoney, sumPaise } from '../../shared/utilities/money.utils';

@Component({
  selector: 'app-sales-overview',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, PageHeaderComponent, PeriodSelectorComponent, StatCardComponent, ChartComponent, BreakdownTableComponent, DataTableComponent],
  template: `
    <div class="page">
      <app-page-header title="Sales Overview" icon="point_of_sale" [subtitle]="'Recognized sales and cash collected · ' + rangeLabel()">
        <app-period-selector
          [selection]="selection()"
          [presets]="['today', 'yesterday', 'this-week', 'last-week', 'this-month', 'last-month', 'this-year', 'last-year', 'custom']"
          (selectionChange)="selection.set($event)"
        ></app-period-selector>
        <a mat-flat-button color="primary" routerLink="/orders/new"><mat-icon>add</mat-icon> New Order</a>
      </app-page-header>

      <div class="stats-grid">
        <app-stat-card label="Today's Sales" [value]="fmt(fixed().today)" icon="today" tone="success"></app-stat-card>
        <app-stat-card label="This Week" [value]="fmt(fixed().week)" icon="date_range" tone="success"></app-stat-card>
        <app-stat-card label="This Month" [value]="fmt(fixed().month)" icon="calendar_month" tone="success"></app-stat-card>
        <app-stat-card label="This Year" [value]="fmt(fixed().year)" icon="event" tone="success"></app-stat-card>
      </div>

      <div class="stats-grid">
        <app-stat-card label="Recognized Sales" [value]="fmt(summary().totalRevenue)" icon="verified" tone="success" [hint]="summary().orders.recognized + ' orders'" tooltip="Revenue from completed orders, minus refunds."></app-stat-card>
        <app-stat-card label="Billed (all open + completed)" [value]="fmt(summary().grossSales)" icon="receipt" tone="secondary" hint="Excludes cancelled orders"></app-stat-card>
        <app-stat-card label="Cash Collected" [value]="fmt(summary().cashCollected)" icon="payments" tone="primary" hint="Payments received − refunds" tooltip="Actual money received. Differs from sales when orders are unpaid or partially paid."></app-stat-card>
        <app-stat-card label="Receivables" [value]="fmt(summary().receivables)" icon="pending" tone="warning" hint="Unpaid on completed orders"></app-stat-card>
        <app-stat-card label="Refunds" [value]="fmt(refunds())" icon="undo" tone="danger" hint="Paid back to customers"></app-stat-card>
        <app-stat-card label="Average Order Value" [value]="fmt(summary().averageOrderValue)" icon="shopping_cart_checkout" tone="info"></app-stat-card>
      </div>

      <div class="grid-2 mb-20">
        <div class="card span-2">
          <div class="card-header">
            <div>
              <h3>Sales Trend</h3>
              <div class="card-sub">Recognized revenue · {{ rangeLabel() }}</div>
            </div>
          </div>
          <app-chart [config]="trendChart()" [height]="300" [empty]="!summary().totalRevenue" ariaLabel="Sales trend"></app-chart>
        </div>
        <div class="card">
          <div class="card-header"><h3>Top Items</h3><span class="muted small">by recognized revenue</span></div>
          <app-breakdown-table [rows]="topItems()" labelHeader="Item" [limit]="10"></app-breakdown-table>
        </div>
        <div class="card">
          <div class="card-header"><h3>Cash Collected by Payment Method</h3></div>
          <app-chart [config]="methodChart()" [height]="220" [empty]="!byMethod().length" ariaLabel="Cash by payment method"></app-chart>
          <div class="mt-16"><app-breakdown-table [rows]="byMethod()" labelHeader="Method"></app-breakdown-table></div>
        </div>
      </div>

      <div class="card flush">
        <div class="card-header"><h3>Recognized Sales · {{ rangeLabel() }}</h3></div>
        <app-data-table
          [data]="recognizedOrders()"
          [columns]="columns"
          [actions]="['view']"
          [rowLink]="rowLink"
          emptyIcon="point_of_sale"
          emptyTitle="No completed sales in this period"
          emptyMessage="Orders appear here once they are marked Completed."
          (view)="router.navigate(['/orders', $event.id])"
        ></app-data-table>
      </div>
    </div>
  `,
  styles: [
    `
      .small {
        font-size: 0.78rem;
      }
    `,
  ],
})
export class SalesOverviewComponent {
  readonly store = inject(FinanceStore);
  readonly router = inject(Router);
  private readonly calc = inject(FinancialCalculationService);
  private readonly chartTheme = injectChartTheme();

  readonly selection = signal<PeriodSelection>({ preset: 'this-month', custom: null });
  readonly range = computed<DateRange>(() => rangeForSelection(this.selection(), this.store.settings().financialYearStartMonth) ?? { start: todayISO(), end: todayISO() });
  readonly rangeLabel = computed(() => describeRange(this.range(), this.store.settings().dateFormat));
  readonly summary = computed(() => this.calc.summarize(this.store.dataset(), this.range(), this.store.revenueRules()));
  readonly rowLink = (o: Order) => ['/orders', o.id];

  readonly fixed = computed(() => {
    const orders = this.store.orders();
    const rules = this.store.revenueRules();
    const r = (p: 'today' | 'this-week' | 'this-month' | 'this-year') => this.calc.totalRevenue(orders, rules, resolvePreset(p));
    return { today: r('today'), week: r('this-week'), month: r('this-month'), year: r('this-year') };
  });

  readonly ordersInRange = computed(() => this.store.orders().filter((o) => isInRange(o.date, this.range())));
  readonly refunds = computed(() => sumPaise(this.ordersInRange().map((o) => o.refundAmount)));
  readonly recognizedOrders = computed(() => this.ordersInRange().filter((o) => this.calc.isRevenueRecognized(o, this.store.revenueRules())));

  readonly topItems = computed<BreakdownRow[]>(() => {
    const items = this.recognizedOrders().flatMap((o) => o.items);
    return this.calc.breakdown(
      items,
      (i) => i.name,
      (i) => i.total,
    );
  });

  readonly byMethod = computed(() =>
    this.calc
      .breakdown(
        this.ordersInRange().filter((o) => o.amountPaid - o.refundAmount > 0),
        (o) => o.paymentMethod,
        (o) => o.amountPaid - o.refundAmount,
      )
      .filter((r) => r.amount > 0),
  );

  readonly trendChart = computed(() => {
    const range = this.range();
    const days = daysBetween(range.start, range.end) + 1;
    const granularity = days <= 62 ? 'day' : days <= 200 ? 'week' : 'month';
    const points = this.calc.trend(this.store.dataset(), range, granularity, this.store.revenueRules());
    return buildCartesianChart(
      points.map((p) => p.label),
      [{ label: 'Revenue', data: points.map((p) => p.revenue), slot: ENTITY_SLOT.revenue }],
      this.chartTheme(),
    );
  });

  readonly methodChart = computed(() => {
    const rows = this.byMethod();
    return buildDoughnutChart(
      rows.map((r) => r.label),
      rows.map((r) => r.amount),
      this.chartTheme(),
    );
  });

  readonly columns: TableColumn<Order>[] = [
    { key: 'id', label: 'Order ID', type: 'link', value: (o) => o.id },
    { key: 'date', label: 'Date', type: 'date', value: (o) => o.date },
    { key: 'customer', label: 'Customer', value: (o) => o.customerName || 'Walk-in', hideOnMobile: true },
    { key: 'paymentStatus', label: 'Payment', type: 'badge', value: (o) => o.paymentStatus, hideOnMobile: true },
    { key: 'total', label: 'Billed', type: 'money', value: (o) => o.total, hideOnMobile: true },
    { key: 'refund', label: 'Refund', type: 'money', value: (o) => o.refundAmount, hideOnMobile: true },
    { key: 'revenue', label: 'Revenue', type: 'money', value: (o) => this.calc.orderRevenue(o, this.store.revenueRules()) },
  ];

  fmt(paise: number): string {
    return formatMoney(paise, { currency: this.store.settings().currency });
  }
}
