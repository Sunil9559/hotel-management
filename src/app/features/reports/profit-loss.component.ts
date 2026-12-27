import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { injectChartTheme } from '../../core/services/chart-theme';
import { ExportService } from '../../core/services/export.service';
import { FinanceStore } from '../../core/services/finance-store.service';
import { NotificationService } from '../../core/services/notification.service';
import { ReportService } from '../../core/services/report.service';
import { ChartComponent } from '../../shared/components/chart/chart.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { PeriodSelection, PeriodSelectorComponent, rangeForSelection } from '../../shared/components/period-selector/period-selector.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { ENTITY_SLOT, buildCartesianChart } from '../../shared/utilities/chart.utils';
import { PeriodPreset } from '../../shared/utilities/date.utils';
import { formatMoney, formatPercent } from '../../shared/utilities/money.utils';
import { ReportTableComponent } from './report-table.component';

@Component({
  selector: 'app-profit-loss',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, PageHeaderComponent, PeriodSelectorComponent, StatCardComponent, ChartComponent, ReportTableComponent],
  template: `
    <div class="page">
      <app-page-header title="Profit & Loss" icon="balance" [subtitle]="report().periodLabel" [breadcrumbs]="[{ label: 'Reports', link: '/reports' }, { label: 'Profit & Loss' }]">
        <app-period-selector [selection]="selection()" [presets]="presets" (selectionChange)="selection.set($event)"></app-period-selector>
        <button mat-flat-button color="primary" (click)="exportPdf()" [disabled]="busy()"><mat-icon>picture_as_pdf</mat-icon> Export PDF</button>
        <button mat-stroked-button (click)="exportExcel()" [disabled]="busy()"><mat-icon>table_view</mat-icon> Excel</button>
      </app-page-header>

      <div class="stats-grid">
        <app-stat-card label="Net Revenue" [value]="fmt(s().totalRevenue)" icon="trending_up" tone="success" [hint]="'Refunds deducted: ' + fmt(s().revenueRefunds)"></app-stat-card>
        <app-stat-card label="Operating Expenses" [value]="fmt(s().operatingExpenses)" icon="trending_down" tone="danger" [hint]="'Food ' + fmt(s().foodExpenses) + ' · Other ' + fmt(s().otherExpenses)"></app-stat-card>
        <app-stat-card [label]="s().netProfit >= 0 ? 'Net Operating Profit' : 'Net Operating Loss'" [value]="fmt(s().netProfit)" icon="savings" [tone]="s().netProfit >= 0 ? 'success' : 'danger'" [negative]="s().netProfit < 0"></app-stat-card>
        <app-stat-card label="Profit Margin" [value]="margin()" icon="percent" [tone]="(s().profitMargin ?? 0) >= 0 ? 'success' : 'danger'" hint="Profit ÷ revenue"></app-stat-card>
      </div>

      <div class="layout">
        <app-report-table [table]="statement()" [statement]="true" [maxRows]="200"></app-report-table>
        <div>
          <div class="card mb-16">
            <div class="card-header"><div><h3>Where revenue goes</h3><div class="card-sub">Per {{ fmtCurrencyUnit() }} of revenue</div></div></div>
            @if (s().totalRevenue > 0) {
              <div class="split">
                <div class="seg food" [style.flex]="share(s().foodExpenses)"></div>
                <div class="seg other" [style.flex]="share(s().otherExpenses)"></div>
                <div class="seg profit" [style.flex]="share(s().netProfit > 0 ? s().netProfit : 0)"></div>
              </div>
              <div class="legend">
                <span><i class="food"></i> Food {{ pctOf(s().foodExpenses) }}</span>
                <span><i class="other"></i> Other expenses {{ pctOf(s().otherExpenses) }}</span>
                <span><i class="profit"></i> Profit {{ pctOf(s().netProfit) }}</span>
              </div>
            } @else {
              <p class="muted">No revenue in this period.</p>
            }
          </div>
          <div class="notice">
            <mat-icon>info</mat-icon>
            <span>Investments ({{ fmt(s().totalInvestment) }} in this period) are capital and are shown as a memo only — they never change operating profit.</span>
          </div>
        </div>
      </div>

      <div class="card mt-16">
        <div class="card-header"><div><h3>Monthly Profit &amp; Loss</h3><div class="card-sub">Revenue, operating expenses and net profit per month</div></div></div>
        <app-chart [config]="chart()" [height]="300" [empty]="!s().totalRevenue && !s().operatingExpenses" ariaLabel="Monthly profit and loss"></app-chart>
      </div>
      <div class="mt-16">
        <app-report-table [table]="monthly()"></app-report-table>
      </div>
    </div>
  `,
  styles: [
    `
      .layout {
        display: grid;
        grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
        gap: 16px;
        align-items: start;
      }
      @media (max-width: 1000px) {
        .layout {
          grid-template-columns: minmax(0, 1fr);
        }
      }
      .split {
        display: flex;
        height: 18px;
        border-radius: 9px;
        overflow: hidden;
        gap: 2px;
        background: var(--neutral-soft);
      }
      .seg.food,
      i.food {
        background: #f47230;
      }
      .seg.other,
      i.other {
        background: #00b894;
      }
      .seg.profit,
      i.profit {
        background: #008a17;
      }
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
        margin-top: 12px;
        font-size: 0.84rem;
      }
      .legend i {
        display: inline-block;
        width: 10px;
        height: 10px;
        border-radius: 3px;
        margin-right: 4px;
      }
    `,
  ],
})
export class ProfitLossComponent {
  readonly store = inject(FinanceStore);
  private readonly reports = inject(ReportService);
  private readonly exporter = inject(ExportService);
  private readonly notify = inject(NotificationService);
  private readonly chartTheme = injectChartTheme();

  readonly presets: PeriodPreset[] = ['this-month', 'last-month', 'this-year', 'last-year', 'this-fy', 'last-fy', 'all', 'custom'];
  readonly selection = signal<PeriodSelection>({ preset: 'this-month', custom: null });
  readonly busy = signal(false);

  readonly report = computed(() =>
    this.reports.build('profit-loss', rangeForSelection(this.selection(), this.store.settings().financialYearStartMonth), this.store.dataset(), this.store.settings()),
  );
  readonly s = computed(() => this.report().summary);
  readonly statement = computed(() => this.report().tables[0]);
  readonly monthly = computed(() => this.report().tables[1]);
  readonly margin = computed(() => formatPercent(this.s().profitMargin));

  readonly chart = computed(() => {
    const t = this.monthly();
    const labels = t.rows.map((r) => String(r[0]));
    const col = (i: number) => t.rows.map((r) => Number(r[i]) || 0);
    return buildCartesianChart(
      labels,
      [
        { label: 'Revenue', data: col(2), slot: ENTITY_SLOT.revenue },
        { label: 'Operating expenses', data: col(5), slot: ENTITY_SLOT.food },
        { label: 'Net profit', data: col(6), slot: ENTITY_SLOT.profit, type: 'line' },
      ],
      this.chartTheme(),
    );
  });

  fmt(paise: number): string {
    return formatMoney(paise, { currency: this.store.settings().currency });
  }

  fmtCurrencyUnit(): string {
    return this.store.settings().currency === 'INR' ? '₹100' : '100 units';
  }

  share(amount: number): number {
    const r = this.s().totalRevenue;
    return r > 0 ? Math.max(0, amount / r) : 0;
  }

  pctOf(amount: number): string {
    const r = this.s().totalRevenue;
    return r > 0 ? formatPercent((amount / r) * 100) : '—';
  }

  async exportPdf(): Promise<void> {
    await this.run(() => this.exporter.exportReportPdf(this.report(), this.store.settings()), 'PDF downloaded.');
  }

  async exportExcel(): Promise<void> {
    await this.run(() => this.exporter.exportExcel(this.report(), this.store.dataset(), this.store.settings()), 'Excel workbook downloaded.');
  }

  private async run(action: () => Promise<void>, success: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await action();
      this.notify.success(success);
    } catch (err) {
      this.notify.error('Export failed.', err);
    } finally {
      this.busy.set(false);
    }
  }
}
