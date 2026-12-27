import { Component, Input, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { FinanceStore } from '../../../core/services/finance-store.service';
import { AppDatePipe } from '../../pipes/app-date.pipe';
import { MoneyPipe } from '../../pipes/money.pipe';
import { StatusBadgeComponent } from '../status-badge/status-badge.component';

/** Ledger lines generated from a source record — shows the record's financial trace. */
@Component({
  selector: 'app-linked-transactions',
  standalone: true,
  imports: [RouterLink, MatIconModule, MoneyPipe, AppDatePipe, StatusBadgeComponent],
  template: `
    <div class="card flush">
      <div class="card-header">
        <div>
          <h3>Linked Ledger Entries</h3>
          <div class="card-sub">Generated automatically from this record; updated whenever it changes.</div>
        </div>
        <a routerLink="/transactions" class="all-link">All transactions <mat-icon>arrow_forward</mat-icon></a>
      </div>
      <div class="table-scroll">
        <table class="simple-table">
          <thead>
            <tr>
              <th>Transaction ID</th>
              <th>Date</th>
              <th>Type</th>
              <th>Status</th>
              <th class="end">Credit</th>
              <th class="end">Debit</th>
              <th class="end">Settled</th>
            </tr>
          </thead>
          <tbody>
            @for (t of lines(); track t.id) {
              <tr>
                <td class="mono">{{ t.id }}</td>
                <td>{{ t.date | appDate }}</td>
                <td><app-status-badge [status]="t.type"></app-status-badge></td>
                <td><app-status-badge [status]="t.paymentStatus"></app-status-badge></td>
                <td class="end text-success">{{ t.credit ? (t.credit | money) : '—' }}</td>
                <td class="end text-danger">{{ t.debit ? (t.debit | money) : '—' }}</td>
                <td class="end">{{ t.settledAmount | money }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="muted empty">No ledger entries (void records and cancelled unpaid orders create none).</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
  styles: [
    `
      .all-link {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 0.85rem;
        text-decoration: none;
      }
      .all-link mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .empty {
        text-align: center;
        padding: 20px;
      }
    `,
  ],
})
export class LinkedTransactionsComponent {
  private readonly store = inject(FinanceStore);
  private readonly source = signal('');
  @Input({ required: true }) set sourceId(value: string) {
    this.source.set(value);
  }
  readonly lines = computed(() => this.store.transactions().filter((t) => t.sourceId === this.source()));
}
