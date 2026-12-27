import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { injectChartTheme } from '../../core/services/chart-theme';
import { ExportService } from '../../core/services/export.service';
import { FinanceStore } from '../../core/services/finance-store.service';
import { NotificationService } from '../../core/services/notification.service';
import { REPORT_TYPES, ReportChartSpec, ReportService, ReportType } from '../../core/services/report.service';
import { ChartComponent } from '../../shared/components/chart/chart.component';
import { FinancialDefinitionsComponent } from '../../shared/components/financial-definitions/financial-definitions.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { PeriodSelection, PeriodSelectorComponent, rangeForSelection } from '../../shared/components/period-selector/period-selector.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { ChartTheme, buildCartesianChart, buildDoughnutChart, foldBreakdown } from '../../shared/utilities/chart.utils';
import { PeriodPreset } from '../../shared/utilities/date.utils';
import { formatMoney, formatPercent } from '../../shared/utilities/money.utils';
import { ReportTableComponent } from './report-table.component';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    PageHeaderComponent,
    PeriodSelectorComponent,
    StatCardComponent,
    ChartComponent,
    ReportTableComponent,
    FinancialDefinitionsComponent,
  ],
  template: `
    <div class="page">
      <app-page-header title="Reports" icon="assessment" subtitle="Choose a report and period. Exports use exactly the figures shown here.">
        <a mat-stroked-button routerLink="/reports/profit-loss"><mat-icon>balance</mat-icon> Profit &amp; Loss page</a>
      </app-page-header>

      <div class="types mb-20">
        @for (t of types; track t.value) {
          <button type="button" class="type" [class.active]="type() === t.value" (click)="type.set(t.value)">
            <mat-icon>{{ t.icon }}</mat-icon>
            <span class="t-label">{{ t.label }}</span>
            <span class="t-desc">{{ t.description }}</span>
          </button>
        }
      </div>

      <div class="card filter-card toolbar">
        <app-period-selector [selection]="selection()" [presets]="presets" (selectionChange)="selection.set($event)"></app-period-selector>
        <span class="spacer"></span>
        <button mat-stroked-button (click)="exportPdf()" [disabled]="busy()">
          <mat-icon>picture_as_pdf</mat-icon> Export PDF
        </button>
        <button mat-flat-button color="primary" (click)="exportExcel()" [disabled]="busy()">
          @if (busy()) {
            <mat-spinner diameter="18"></mat-spinner>
          } @else {
            <mat-icon>table_view</mat-icon>
          }
          Export Excel
        </button>
      </div>

      <div class="report-title mb-16">
        <h2>{{ report().title }}</h2>
        <span class="muted">{{ store.settings().hotelName }} · {{ report().periodLabel }}</span>
      </div>

      <div class="stats-grid">
        @for (row of report().summaryRows; track row.label) {
          <app-stat-card
            [label]="row.label"
            [value]="format(row.value, row.kind)"
            [icon]="iconFor(row.label)"
            [tone]="toneFor(row.label, row.value)"
            [negative]="row.kind === 'money' && (row.value ?? 0) < 0"
          ></app-stat-card>
        }
      </div>

      @if (charts().length) {
        <div class="grid-2 mb-20">
          @for (c of charts(); track c.title) {
            <div class="card">
              <div class="card-header"><h3>{{ c.title }}</h3></div>
              <app-chart [config]="c.config" [height]="280" [empty]="c.empty" [ariaLabel]="c.title"></app-chart>
            </div>
          }
        </div>
      }

      @for (t of report().tables; track t.title) {
        <app-report-table [table]="t" [statement]="report().type === 'profit-loss' && t.columns.length === 2"></app-report-table>
      }

      <app-financial-definitions></app-financial-definitions>
    </div>
  `,
  styles: [
    `
      .types {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
        gap: 10px;
      }
      .type {
        display: grid;
        grid-template-columns: 34px 1fr;
        grid-template-rows: auto auto;
        column-gap: 10px;
        text-align: left;
        padding: 12px 14px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        cursor: pointer;
        font: inherit;
        color: var(--text);
        transition: border-color 0.15s, box-shadow 0.15s;
      }
      .type mat-icon {
        grid-row: span 2;
        align-self: center;
        color: var(--secondary);
      }
      .type:hover {
        border-color: var(--secondary);
      }
      .type.active {
        border-color: var(--secondary);
        box-shadow: 0 0 0 3px var(--secondary-soft);
        background: var(--secondary-soft);
      }
      .t-label {
        font-weight: 700;
        font-size: 0.86rem;
      }
      .t-desc {
        font-size: 0.74rem;
        color: var(--text-muted);
      }
      .toolbar {
        display: flex;
        gap: 10px;
        align-items: center;
        flex-wrap: wrap;
      }
      .report-title h2 {
        margin: 0;
        font-size: 1.25rem;
      }
      mat-spinner {
        display: inline-block;
        margin-right: 6px;
      }
    `,
  ],
})
export class ReportsComponent {
  readonly store = inject(FinanceStore);
  private readonly reports = inject(ReportService);
  private readonly exporter = inject(ExportService);
  private readonly notify = inject(NotificationService);
  private readonly chartTheme = injectChartTheme();

  readonly types = REPORT_TYPES;
  readonly presets: PeriodPreset[] = ['all', 'today', 'yesterday', 'this-week', 'last-week', 'this-month', 'last-month', 'this-year', 'last-year', 'this-fy', 'last-fy', 'custom'];

  readonly type = signal<ReportType>((inject(ActivatedRoute).snapshot.queryParamMap.get('type') as ReportType) || 'monthly');
  readonly selection = signal<PeriodSelection>({ preset: 'this-month', custom: null });
  readonly busy = signal(false);

  readonly range = computed(() => rangeForSelection(this.selection(), this.store.settings().financialYearStartMonth));
  readonly report = computed(() => {
    const type = REPORT_TYPES.some((t) => t.value === this.type()) ? this.type() : 'monthly';
    return this.reports.build(type, this.range(), this.store.dataset(), this.store.settings());
  });

  readonly charts = computed(() => this.report().charts.map((spec) => this.toChart(spec, this.chartTheme())));

  private toChart(spec: ReportChartSpec, theme: ChartTheme) {
    const empty = spec.series.every((s) => s.data.every((v) => !v));
    if (spec.kind === 'doughnut') {
      const isCount = spec.title.startsWith('Orders');
      const rows = isCount
        ? spec.labels.map((label, i) => ({ label, amount: spec.series[0].data[i] }))
        : foldBreakdown(spec.labels.map((label, i) => ({ label, amount: spec.series[0].data[i] })));
      return { title: spec.title, empty, config: buildDoughnutChart(rows.map((r) => r.label), rows.map((r) => r.amount), theme, isCount) };
    }
    return {
      title: spec.title,
      empty,
      config: buildCartesianChart(
        spec.labels,
        spec.series.map((s) => ({ label: s.label, data: s.data, slot: s.slot, type: spec.kind === 'line' ? 'line' : 'bar' })),
        theme,
        { type: spec.kind === 'line' ? 'line' : 'bar' },
      ),
    };
  }

  format(value: number | null, kind: 'money' | 'number' | 'percent'): string {
    if (kind === 'percent') return formatPercent(value);
    if (kind === 'number') return String(value ?? 0);
    return formatMoney(value ?? 0, { currency: this.store.settings().currency });
  }

  iconFor(label: string): string {
    if (label.includes('Investment')) return 'account_balance';
    if (label.includes('Revenue')) return 'trending_up';
    if (label.includes('Food')) return 'shopping_basket';
    if (label.includes('Other')) return 'payments';
    if (label.includes('Expenses')) return 'trending_down';
    if (label.includes('Profit') || label.includes('Loss')) return 'savings';
    if (label.includes('Margin')) return 'percent';
    if (label.includes('Cash')) return 'account_balance_wallet';
    return 'receipt_long';
  }

  toneFor(label: string, value: number | null): 'success' | 'danger' | 'warning' | 'purple' | 'secondary' | 'neutral' {
    if (label.includes('Investment')) return 'purple';
    if (label.includes('Revenue')) return 'success';
    if (label.includes('Profit') || label.includes('Loss') || label.includes('Margin')) return (value ?? 0) >= 0 ? 'success' : 'danger';
    if (label.includes('Expenses')) return 'warning';
    if (label.includes('Cancelled')) return 'danger';
    if (label.includes('Cash')) return 'secondary';
    return 'neutral';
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
