import { Component, Input, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ExpenseRepository } from '../../core/repositories/repositories';
import { ConfirmService } from '../../core/services/confirm.service';
import { FinanceStore } from '../../core/services/finance-store.service';
import { NotificationService } from '../../core/services/notification.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LinkedTransactionsComponent } from '../../shared/components/linked-transactions/linked-transactions.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { AppDatePipe } from '../../shared/pipes/app-date.pipe';
import { MoneyPipe } from '../../shared/pipes/money.pipe';

@Component({
  selector: 'app-expense-detail',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, PageHeaderComponent, EmptyStateComponent, StatusBadgeComponent, LinkedTransactionsComponent, MoneyPipe, AppDatePipe],
  template: `
    <div class="page detail-page">
      <app-page-header title="Expense Details" icon="payments" [breadcrumbs]="[{ label: 'Other Expenses', link: '/expenses' }, { label: id }]">
        @if (record(); as r) {
          <button mat-stroked-button color="warn" (click)="remove()"><mat-icon>delete_outline</mat-icon> Delete</button>
          <a mat-flat-button color="primary" [routerLink]="['/expenses', r.id, 'edit']"><mat-icon>edit</mat-icon> Edit</a>
        }
      </app-page-header>

      @if (record(); as r) {
        <div class="card mb-16">
          <div class="hero">
            <div>
              <div class="muted">{{ r.category }}</div>
              <h2 class="title">{{ r.title }}</h2>
              <div class="hero-amount" [class.muted]="r.status === 'Void'">{{ r.amount | money }}</div>
            </div>
            <div class="badges">
              <app-status-badge [status]="r.paymentStatus"></app-status-badge>
              <app-status-badge [status]="r.status"></app-status-badge>
            </div>
          </div>
          @if (r.status === 'Void') {
            <div class="notice warning mt-16"><mat-icon>block</mat-icon><span>This record is void and excluded from all totals.</span></div>
          }
        </div>
        <div class="card mb-16">
          <div class="detail-grid">
            <div class="field"><div class="field-label">Expense ID</div><div class="field-value mono">{{ r.id }}</div></div>
            <div class="field"><div class="field-label">Expense date</div><div class="field-value">{{ r.date | appDate }}</div></div>
            <div class="field"><div class="field-label">Vendor / payee</div><div class="field-value">{{ r.payee || '—' }}</div></div>
            <div class="field"><div class="field-label">Payment method</div><div class="field-value">{{ r.paymentMethod }}</div></div>
            <div class="field"><div class="field-label">Amount paid</div><div class="field-value">{{ r.amountPaid | money }}</div></div>
            <div class="field"><div class="field-label">Balance due</div><div class="field-value" [class.text-danger]="r.amount > r.amountPaid">{{ r.amount - r.amountPaid | money }}</div></div>
            <div class="field full"><div class="field-label">Description</div><div class="field-value">{{ r.description || '—' }}</div></div>
            <div class="field full"><div class="field-label">Notes</div><div class="field-value">{{ r.notes || '—' }}</div></div>
            <div class="field"><div class="field-label">Created</div><div class="field-value">{{ r.createdAt | appDate: 'datetime' }}</div></div>
            <div class="field"><div class="field-label">Last updated</div><div class="field-value">{{ r.updatedAt | appDate: 'datetime' }}</div></div>
          </div>
        </div>
        <app-linked-transactions [sourceId]="r.id"></app-linked-transactions>
      } @else if (!store.loading()) {
        <div class="card">
          <app-empty-state icon="search_off" title="Expense not found" message="It may have been deleted.">
            <a mat-flat-button color="primary" routerLink="/expenses">Back to expenses</a>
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
        gap: 12px;
      }
      .title {
        margin: 4px 0 2px;
        font-size: 1.15rem;
      }
      .badges {
        display: flex;
        gap: 6px;
      }
    `,
  ],
})
export class ExpenseDetailComponent {
  private readonly recordId = signal('');
  @Input() set id(value: string) {
    this.recordId.set(value ?? '');
  }
  get id(): string {
    return this.recordId();
  }

  readonly store = inject(FinanceStore);
  private readonly repo = inject(ExpenseRepository);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);
  private readonly router = inject(Router);

  readonly record = computed(() => this.store.expenses().find((e) => e.id === this.recordId()));

  async remove(): Promise<void> {
    const r = this.record();
    if (!r) return;
    if (!(await this.confirm.confirmDelete(`expense ${r.id}`, `"${r.title}" will be removed and expense totals recalculated.`))) return;
    try {
      await this.repo.delete(r.id);
      this.notify.success('Expense deleted.');
      await this.router.navigate(['/expenses']);
    } catch (err) {
      this.notify.error('Could not delete the expense.', err);
    }
  }
}
