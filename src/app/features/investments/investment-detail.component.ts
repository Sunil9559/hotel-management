import { Component, Input, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { InvestmentRepository } from '../../core/repositories/repositories';
import { ConfirmService } from '../../core/services/confirm.service';
import { FinanceStore } from '../../core/services/finance-store.service';
import { NotificationService } from '../../core/services/notification.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LinkedTransactionsComponent } from '../../shared/components/linked-transactions/linked-transactions.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { AppDatePipe } from '../../shared/pipes/app-date.pipe';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { formatMoney } from '../../shared/utilities/money.utils';

@Component({
  selector: 'app-investment-detail',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, PageHeaderComponent, EmptyStateComponent, StatusBadgeComponent, LinkedTransactionsComponent, MoneyPipe, AppDatePipe],
  template: `
    <div class="page detail-page">
      <app-page-header title="Investment Details" icon="account_balance" [breadcrumbs]="[{ label: 'Investments', link: '/investments' }, { label: id }]">
        @if (record(); as r) {
          <button mat-stroked-button color="warn" (click)="remove()"><mat-icon>delete_outline</mat-icon> Delete</button>
          <a mat-flat-button color="primary" [routerLink]="['/investments', r.id, 'edit']"><mat-icon>edit</mat-icon> Edit</a>
        }
      </app-page-header>

      @if (record(); as r) {
        <div class="card mb-16">
          <div class="hero">
            <div>
              <div class="muted">{{ r.type }}</div>
              <div class="hero-amount" [class.muted]="r.status === 'Void'">{{ r.amount | money }}</div>
            </div>
            <app-status-badge [status]="r.status"></app-status-badge>
          </div>
          @if (r.status === 'Void') {
            <div class="notice warning mt-16"><mat-icon>block</mat-icon><span>This record is void and excluded from all totals.</span></div>
          }
        </div>
        <div class="card mb-16">
          <div class="detail-grid">
            <div class="field"><div class="field-label">Investment ID</div><div class="field-value mono">{{ r.id }}</div></div>
            <div class="field"><div class="field-label">Investment date</div><div class="field-value">{{ r.date | appDate }}</div></div>
            <div class="field"><div class="field-label">Investor</div><div class="field-value">{{ r.investorName }}</div></div>
            <div class="field"><div class="field-label">Payment method</div><div class="field-value">{{ r.paymentMethod }}</div></div>
            <div class="field full"><div class="field-label">Description</div><div class="field-value">{{ r.description || '—' }}</div></div>
            <div class="field full"><div class="field-label">Notes</div><div class="field-value">{{ r.notes || '—' }}</div></div>
            <div class="field"><div class="field-label">Created</div><div class="field-value">{{ r.createdAt | appDate: 'datetime' }}</div></div>
            <div class="field"><div class="field-label">Last updated</div><div class="field-value">{{ r.updatedAt | appDate: 'datetime' }}</div></div>
          </div>
        </div>
        <app-linked-transactions [sourceId]="r.id"></app-linked-transactions>
      } @else if (!store.loading()) {
        <div class="card">
          <app-empty-state icon="search_off" title="Investment not found" message="It may have been deleted.">
            <a mat-flat-button color="primary" routerLink="/investments">Back to investments</a>
          </app-empty-state>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .detail-page {
        max-width: 1000px;
      }
      .hero {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
      }
    `,
  ],
})
export class InvestmentDetailComponent {
  private readonly recordId = signal('');
  @Input() set id(value: string) {
    this.recordId.set(value ?? '');
  }
  get id(): string {
    return this.recordId();
  }
  readonly store = inject(FinanceStore);
  private readonly repo = inject(InvestmentRepository);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);
  private readonly router = inject(Router);

  /** Read from the reactive store so the page refreshes after any change. */
  readonly record = computed(() => this.store.investments().find((i) => i.id === this.recordId()));

  async remove(): Promise<void> {
    const r = this.record();
    if (!r) return;
    const amount = formatMoney(r.amount, { currency: this.store.settings().currency });
    if (!(await this.confirm.confirmDelete(`investment ${r.id}`, `${amount} from ${r.investorName} will be removed and all totals recalculated. This cannot be undone.`))) return;
    try {
      await this.repo.delete(r.id);
      this.notify.success('Investment deleted.');
      await this.router.navigate(['/investments']);
    } catch (err) {
      this.notify.error('Could not delete the investment.', err);
    }
  }
}
