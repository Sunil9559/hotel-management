import { Component, Input } from '@angular/core';
import { BreakdownRow } from '../../../core/models';
import { MoneyPipe } from '../../pipes/money.pipe';
import { EmptyStateComponent } from '../empty-state/empty-state.component';

/** Ranked list with share bars — the table view that accompanies breakdown charts. */
@Component({
  selector: 'app-breakdown-table',
  standalone: true,
  imports: [MoneyPipe, EmptyStateComponent],
  template: `
    @if (rows.length) {
      <table class="breakdown">
        <thead>
          <tr>
            <th>{{ labelHeader }}</th>
            <th class="end">Entries</th>
            <th class="end">Amount</th>
            <th class="end share-col">Share</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows.slice(0, limit); track row.label) {
            <tr>
              <td>{{ row.label }}</td>
              <td class="end muted">{{ row.count }}</td>
              <td class="end num">{{ row.amount | money }}</td>
              <td class="end share-col">
                <div class="share">
                  <div class="bar"><span [style.width.%]="row.share"></span></div>
                  <span class="pct">{{ row.share.toFixed(1) }}%</span>
                </div>
              </td>
            </tr>
          }
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td class="end">{{ totalCount() }}</td>
            <td class="end num">{{ total() | money }}</td>
            <td class="share-col"></td>
          </tr>
        </tfoot>
      </table>
    } @else {
      <app-empty-state [compact]="true" icon="donut_large" title="No data" [message]="emptyMessage"></app-empty-state>
    }
  `,
  styles: [
    `
      .breakdown {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.86rem;
      }
      th {
        text-align: left;
        font-size: 0.74rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--text-muted);
        font-weight: 600;
        padding: 8px 6px;
        border-bottom: 1px solid var(--border);
      }
      td {
        padding: 9px 6px;
        border-bottom: 1px solid var(--border);
        color: var(--text);
      }
      tfoot td {
        font-weight: 700;
        border-bottom: none;
      }
      .end {
        text-align: right;
      }
      .muted {
        color: var(--text-muted);
      }
      .num {
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        font-weight: 600;
      }
      .share-col {
        width: 150px;
      }
      .share {
        display: flex;
        align-items: center;
        gap: 8px;
        justify-content: flex-end;
      }
      .bar {
        flex: 1;
        height: 6px;
        border-radius: 3px;
        background: var(--neutral-soft);
        overflow: hidden;
        max-width: 90px;
      }
      .bar span {
        display: block;
        height: 100%;
        background: var(--secondary);
        border-radius: 3px;
      }
      .pct {
        width: 46px;
        color: var(--text-muted);
        font-size: 0.78rem;
      }
      @media (max-width: 600px) {
        .share-col {
          display: none;
        }
      }
    `,
  ],
})
export class BreakdownTableComponent {
  @Input({ required: true }) rows: BreakdownRow[] = [];
  @Input() labelHeader = 'Category';
  @Input() limit = 50;
  @Input() emptyMessage = 'No records in this period.';

  total(): number {
    return this.rows.reduce((s, r) => s + r.amount, 0);
  }

  totalCount(): number {
    return this.rows.reduce((s, r) => s + r.count, 0);
  }
}
