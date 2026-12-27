import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { injectChartTheme } from '../../core/services/chart-theme';
import { FinanceStore } from '../../core/services/finance-store.service';
import { FinancialCalculationService } from '../../core/services/financial-calculation.service';
import { ChartComponent } from '../../shared/components/chart/chart.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { FinancialDefinitionsComponent } from '../../shared/components/financial-definitions/financial-definitions.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { PeriodSelection, PeriodSelectorComponent, rangeForSelection } from '../../shared/components/period-selector/period-selector.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { AppDatePipe } from '../../shared/pipes/app-date.pipe';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { PercentValuePipe } from '../../shared/pipes/percent-value.pipe';
import { ENTITY_SLOT, buildCartesianChart, buildDoughnutChart, foldBreakdown } from '../../shared/utilities/chart.utils';
import { DateRange, addDays, addMonths, describeRange, endOfMonth, previousPeriod, startOfMonth, todayISO } from '../../shared/utilities/date.utils';
import { formatMoney } from '../../shared/utilities/money.utils';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatTabsModule,
    PageHeaderComponent,
    PeriodSelectorComponent,
    StatCardComponent,
    ChartComponent,
    EmptyStateComponent,
    StatusBadgeComponent,
    FinancialDefinitionsComponent,
    MoneyPipe,
    AppDatePipe,
    PercentValuePipe,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  readonly store = inject(FinanceStore);
  private readonly calc = inject(FinancialCalculationService);
  private readonly chartTheme = injectChartTheme();

  readonly selection = signal<PeriodSelection>({ preset: this.store.settings().dashboardDefaultPeriod, custom: null });

  readonly range = computed<DateRange>(
    () => rangeForSelection(this.selection(), this.store.settings().financialYearStartMonth) ?? { start: todayISO(), end: todayISO() },
  );
  readonly rangeLabel = computed(() => describeRange(this.range(), this.store.settings().dateFormat));
  readonly previousRange = computed(() => previousPeriod(this.range()));

  readonly current = computed(() => this.calc.summarize(this.store.dataset(), this.range(), this.store.revenueRules()));
  readonly previous = computed(() => this.calc.summarize(this.store.dataset(), this.previousRange(), this.store.revenueRules()));
  readonly overall = computed(() => this.calc.summarize(this.store.dataset(), null, this.store.revenueRules()));
  readonly cashPosition = computed(() => this.calc.netCashPosition(this.store.transactions(), this.store.settings().openingCashBalance));
  readonly recovery = computed(() => this.calc.investmentRecovery(this.store.transactions()));
  /** Progress bar width, clamped to 0–100 %. */
  readonly recoveryBar = computed(() => Math.min(100, Math.max(0, this.recovery().percent ?? 0)));

  readonly change = computed(() => {
    const c = this.current();
    const p = this.previous();
    const ch = (a: number, b: number) => this.calc.percentChange(a, b);
    return {
      investment: ch(c.totalInvestment, p.totalInvestment),
      revenue: ch(c.totalRevenue, p.totalRevenue),
      expenses: ch(c.operatingExpenses, p.operatingExpenses),
      food: ch(c.foodExpenses, p.foodExpenses),
      other: ch(c.otherExpenses, p.otherExpenses),
      profit: ch(c.netProfit, p.netProfit),
      orders: ch(c.orders.total, p.orders.total),
      aov: ch(c.averageOrderValue, p.averageOrderValue),
    };
  });

  // ── Charts ──
  private readonly last30 = computed(() => ({ start: addDays(todayISO(), -29), end: todayISO() }));
  private readonly trendRange = computed(() => {
    const months = Math.min(Math.max(this.store.settings().dashboardTrendMonths || 12, 3), 36);
    const today = todayISO();
    return { start: addMonths(startOfMonth(today), -(months - 1)), end: endOfMonth(today) };
  });
  private readonly monthly = computed(() => this.calc.trend(this.store.dataset(), this.trendRange(), 'month', this.store.revenueRules()));

  readonly dailySalesChart = computed(() => {
    const points = this.calc.trend(this.store.dataset(), this.last30(), 'day', this.store.revenueRules());
    return buildCartesianChart(
      points.map((p) => p.label),
      [{ label: 'Revenue', data: points.map((p) => p.revenue), slot: ENTITY_SLOT.revenue }],
      this.chartTheme(),
    );
  });

  readonly monthlyRevenueChart = computed(() => {
    const points = this.monthly();
    return buildCartesianChart(
      points.map((p) => p.label),
      [{ label: 'Revenue', data: points.map((p) => p.revenue), slot: ENTITY_SLOT.revenue, type: 'line', fill: true }],
      this.chartTheme(),
      { type: 'line' },
    );
  });

  readonly monthlyExpenseChart = computed(() => {
    const points = this.monthly();
    return buildCartesianChart(
      points.map((p) => p.label),
      [
        { label: 'Food purchases', data: points.map((p) => p.foodExpenses), slot: ENTITY_SLOT.food, stack: 'exp' },
        { label: 'Other expenses', data: points.map((p) => p.otherExpenses), slot: ENTITY_SLOT.other, stack: 'exp' },
      ],
      this.chartTheme(),
      { stacked: true },
    );
  });

  readonly profitLossChart = computed(() => {
    const points = this.monthly();
    return buildCartesianChart(
      points.map((p) => p.label),
      [
        { label: 'Revenue', data: points.map((p) => p.revenue), slot: ENTITY_SLOT.revenue },
        { label: 'Operating expenses', data: points.map((p) => p.operatingExpenses), slot: ENTITY_SLOT.food },
        { label: 'Net profit', data: points.map((p) => p.profit), slot: ENTITY_SLOT.profit, type: 'line' },
      ],
      this.chartTheme(),
    );
  });

  readonly investmentChart = computed(() => {
    const points = this.calc.investmentGrowth(this.store.investments(), this.trendRange(), 'month');
    return buildCartesianChart(
      points.map((p) => p.label),
      [{ label: 'Cumulative investment', data: points.map((p) => p.cumulative), slot: ENTITY_SLOT.investment, type: 'line', fill: true }],
      this.chartTheme(),
      { type: 'line' },
    );
  });

  readonly foodBreakdown = computed(() => this.calc.foodBreakdown(this.store.purchases(), 'category', this.range()));
  readonly foodChart = computed(() => {
    const rows = foldBreakdown(this.foodBreakdown(), 9);
    return buildCartesianChart(
      rows.map((r) => r.label),
      [{ label: 'Food purchases', data: rows.map((r) => r.amount), slot: ENTITY_SLOT.food }],
      this.chartTheme(),
    );
  });

  /** Food purchases as one slice + each operational expense category. */
  readonly expenseDistribution = computed(() => {
    const food = this.current().foodExpenses;
    const other = this.calc.expenseBreakdown(this.store.expenses(), this.range());
    const rows = [...(food ? [{ label: 'Food purchases', amount: food }] : []), ...other].sort((a, b) => b.amount - a.amount);
    return foldBreakdown(rows);
  });
  readonly expenseChart = computed(() => {
    const rows = this.expenseDistribution();
    return buildDoughnutChart(
      rows.map((r) => r.label),
      rows.map((r) => r.amount),
      this.chartTheme(),
    );
  });

  readonly orderChart = computed(() => {
    const s = this.current().orders;
    const labels = ['Completed', 'Pending', 'In Preparation', 'Ready', 'Cancelled'];
    const values = [s.completed, s.pending, s.inPreparation, s.ready, s.cancelled];
    return buildDoughnutChart(labels, values, this.chartTheme(), true);
  });

  // ── Recent activity ──
  readonly recentInvestments = computed(() => this.store.investments().slice(0, 5));
  readonly recentOrders = computed(() => this.store.orders().slice(0, 5));
  readonly recentPurchases = computed(() => this.store.purchases().slice(0, 5));
  readonly recentExpenses = computed(() => this.store.expenses().slice(0, 5));
  readonly recentTransactions = computed(() => this.store.transactions().slice(0, 6));

  fmt(paise: number): string {
    return formatMoney(paise, { currency: this.store.settings().currency });
  }
}
