import { Component, Input } from '@angular/core';
import { ReportCell, ReportColumn, ReportTable } from '../../core/services/report.service';
import { AppDatePipe } from '../../shared/pipes/app-date.pipe';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { PercentValuePipe } from '../../shared/pipes/percent-value.pipe';

/** Renders any ReportTable (the same structure the PDF/Excel exports use). */
@Component({
  selector: 'app-report-table',
  standalone: true,
  imports: [MoneyPipe, AppDatePipe, PercentValuePipe],
  template: `
    <div class="card flush mb-16">
      <div class="card-header">
        <h3>{{ table.title }}</h3>
        <span class="muted small">{{ table.rows.length }} row{{ table.rows.length === 1 ? '' : 's' }}</span>
      </div>
      <div class="table-scroll" [class.limit]="table.rows.length > maxRows">
        <table class="simple-table">
          <thead>
            <tr>
              @for (c of table.columns; track $index) {
                <th [class.end]="isNumeric(c)">{{ c.header }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of table.rows; track $index) {
              <tr [class.section]="statement && row[1] === null" [class.grand]="statement && isGrand(row)">
                @for (cell of row; track i; let i = $index) {
                  <td [class.end]="isNumeric(table.columns[i])" [class.text-danger]="isNegative(cell, table.columns[i])">
                    @switch (table.columns[i].kind) {
                      @case ('money') {
                        @if (cell !== null) {
                          {{ asNumber(cell) | money }}
                        }
                      }
                      @case ('percent') {
                        {{ asNullableNumber(cell) | pct }}
                      }
                      @case ('date') {
                        {{ asString(cell) | appDate }}
                      }
                      @default {
                        {{ cell }}
                      }
                    }
                  </td>
                }
              </tr>
            } @empty {
              <tr>
                <td [attr.colspan]="table.columns.length" class="muted empty">No records for this period.</td>
              </tr>
            }
          </tbody>
          @if (table.totals && table.rows.length) {
            <tfoot>
              <tr>
                @for (cell of table.totals; track i; let i = $index) {
                  <td [class.end]="isNumeric(table.columns[i])">
                    @if (cell !== null) {
                      @switch (table.columns[i].kind) {
                        @case ('money') {
                          {{ asNumber(cell) | money }}
                        }
                        @case ('percent') {
                          {{ asNullableNumber(cell) | pct }}
                        }
                        @default {
                          {{ cell }}
                        }
                      }
                    }
                  </td>
                }
              </tr>
            </tfoot>
          }
        </table>
      </div>
    </div>
  `,
  styles: [
    `
      .small {
        font-size: 0.8rem;
      }
      .limit {
        max-height: 520px;
        overflow-y: auto;
      }
      .empty {
        text-align: center;
        padding: 20px;
      }
      thead th {
        position: sticky;
        top: 0;
        z-index: 1;
      }
    `,
  ],
})
export class ReportTableComponent {
  @Input({ required: true }) table!: ReportTable;
  /** Statement layout (P&L): section headings and grand totals styled. */
  @Input() statement = false;
  @Input() maxRows = 15;

  isNumeric(c: ReportColumn): boolean {
    return c.kind === 'money' || c.kind === 'number' || c.kind === 'percent';
  }

  isNegative(cell: ReportCell, c: ReportColumn): boolean {
    return c.kind === 'money' && typeof cell === 'number' && cell < 0;
  }

  isGrand(row: ReportCell[]): boolean {
    return /^NET OPERATING/.test(String(row[0]));
  }

  asNumber(v: ReportCell): number {
    return typeof v === 'number' ? v : Number(v ?? 0);
  }

  asNullableNumber(v: ReportCell): number | null {
    return v === null ? null : this.asNumber(v);
  }

  asString(v: ReportCell): string {
    return v === null ? '' : String(v);
  }
}
