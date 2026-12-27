import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { FinancialTransaction, ManualTransactionInput, PAYMENT_METHODS, PaymentMethod } from '../../core/models';
import { TransactionRepository } from '../../core/repositories/repositories';
import { FinanceStore } from '../../core/services/finance-store.service';
import { SOURCE_ROUTES } from '../../core/services/ledger-rules';
import { NotificationService } from '../../core/services/notification.service';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { SelectOnFocusDirective } from '../../shared/directives/select-on-focus.directive';
import { AppDatePipe } from '../../shared/pipes/app-date.pipe';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { todayISO } from '../../shared/utilities/date.utils';
import { AppValidators, errorMessage } from '../../shared/utilities/form.utils';
import { fromPaise, toPaise } from '../../shared/utilities/money.utils';

/** Add / edit an "Other Income" or "Other Payment" ledger entry. */
@Component({
  selector: 'app-manual-transaction-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule, MatIconModule, SelectOnFocusDirective],
  template: `
    <h2 mat-dialog-title>{{ data ? 'Edit' : 'Add' }} manual entry</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content>
        <p class="muted hint">Use this for money that isn't an order, purchase, expense or investment — e.g. scrap sales, interest received, owner withdrawals.</p>
        <div class="grid">
          <mat-form-field>
            <mat-label>Type</mat-label>
            <mat-select formControlName="type">
              <mat-option value="Other Income">Other Income (credit)</mat-option>
              <mat-option value="Other Payment">Other Payment (debit)</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Date</mat-label>
            <input matInput type="date" formControlName="date" />
            <mat-error>{{ err('date', 'Date') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Amount</mat-label>
            <span matTextPrefix>₹&nbsp;</span>
            <input matInput type="number" min="0.01" step="0.01" formControlName="amount" appSelectOnFocus />
            <mat-error>{{ err('amount', 'Amount') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Payment method</mat-label>
            <mat-select formControlName="paymentMethod">
              @for (m of methods; track m) {
                <mat-option [value]="m">{{ m }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Description</mat-label>
            <input matInput formControlName="description" maxlength="200" />
            <mat-error>{{ err('description', 'Description') }}</mat-error>
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Notes</mat-label>
            <textarea matInput rows="2" formControlName="notes" maxlength="500"></textarea>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-stroked-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button color="primary" type="submit" [disabled]="saving()"><mat-icon>save</mat-icon> Save</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: [
    `
      .grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 4px 14px;
      }
      .full {
        grid-column: 1 / -1;
      }
      .hint {
        font-size: 0.84rem;
        margin-top: 0;
      }
      @media (max-width: 560px) {
        .grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class ManualTransactionDialogComponent {
  readonly data = inject<FinancialTransaction | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ManualTransactionDialogComponent>);
  private readonly repo = inject(TransactionRepository);
  private readonly notify = inject(NotificationService);
  private readonly store = inject(FinanceStore);
  readonly methods = PAYMENT_METHODS;
  readonly saving = signal(false);

  readonly form = inject(FormBuilder).nonNullable.group({
    type: [(this.data?.type ?? 'Other Income') as 'Other Income' | 'Other Payment'],
    date: [this.data?.date ?? todayISO(), [Validators.required, AppValidators.businessDate]],
    amount: [this.data ? fromPaise(this.data.credit || this.data.debit) : (null as number | null), [Validators.required, AppValidators.positiveAmount, AppValidators.maxTwoDecimals]],
    paymentMethod: [(this.data?.paymentMethod ?? this.store.settings().defaultPaymentMethod) as PaymentMethod],
    description: [this.data?.description ?? '', [Validators.required, Validators.maxLength(200)]],
    notes: [this.data?.notes ?? '', Validators.maxLength(500)],
  });

  err(name: 'date' | 'amount' | 'description', label: string): string {
    return errorMessage(this.form.controls[name], label);
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const input: ManualTransactionInput = { ...v, amount: toPaise(v.amount), description: v.description.trim(), notes: v.notes.trim() };
    this.saving.set(true);
    try {
      if (this.data) await this.repo.updateManual(this.data.id, input);
      else await this.repo.createManual(input);
      this.notify.success('Entry saved.');
      this.ref.close(true);
    } catch (err) {
      this.notify.error('Could not save the entry.', err);
    } finally {
      this.saving.set(false);
    }
  }
}

/** Read-only details of a ledger line with a link to its source record. */
@Component({
  selector: 'app-transaction-detail-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatIconModule, StatusBadgeComponent, MoneyPipe, AppDatePipe],
  template: `
    <h2 mat-dialog-title>Transaction details</h2>
    <mat-dialog-content>
      <div class="detail-grid">
        <div class="field"><div class="field-label">Transaction ID</div><div class="field-value mono">{{ t.id }}</div></div>
        <div class="field"><div class="field-label">Date</div><div class="field-value">{{ t.date | appDate }}</div></div>
        <div class="field"><div class="field-label">Type</div><div class="field-value"><app-status-badge [status]="t.type"></app-status-badge></div></div>
        <div class="field"><div class="field-label">Payment status</div><div class="field-value"><app-status-badge [status]="t.paymentStatus"></app-status-badge></div></div>
        <div class="field"><div class="field-label">Credit</div><div class="field-value text-success">{{ t.credit | money }}</div></div>
        <div class="field"><div class="field-label">Debit</div><div class="field-value text-danger">{{ t.debit | money }}</div></div>
        <div class="field"><div class="field-label">Settled (cash moved)</div><div class="field-value">{{ t.settledAmount | money }}</div></div>
        <div class="field"><div class="field-label">Payment method</div><div class="field-value">{{ t.paymentMethod }}</div></div>
        <div class="field full"><div class="field-label">Description</div><div class="field-value">{{ t.description }}</div></div>
        <div class="field full"><div class="field-label">Reference</div>
          <div class="field-value">
            @if (t.sourceId) {
              <span class="mono">{{ t.sourceType }} · {{ t.sourceId }}</span>
            } @else {
              Manual entry
            }
          </div>
        </div>
        @if (t.notes) {
          <div class="field full"><div class="field-label">Notes</div><div class="field-value">{{ t.notes }}</div></div>
        }
        <div class="field"><div class="field-label">Created</div><div class="field-value">{{ t.createdAt | appDate: 'datetime' }}</div></div>
        <div class="field"><div class="field-label">Updated</div><div class="field-value">{{ t.updatedAt | appDate: 'datetime' }}</div></div>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button mat-dialog-close>Close</button>
      @if (t.sourceId && t.sourceType !== 'manual') {
        <button mat-flat-button color="primary" (click)="openSource()"><mat-icon>open_in_new</mat-icon> Open source record</button>
      }
    </mat-dialog-actions>
  `,
})
export class TransactionDetailDialogComponent {
  readonly t = inject<FinancialTransaction>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<TransactionDetailDialogComponent>);
  private readonly router = inject(Router);

  openSource(): void {
    if (this.t.sourceType === 'manual' || !this.t.sourceId) return;
    this.ref.close();
    void this.router.navigate([SOURCE_ROUTES[this.t.sourceType], this.t.sourceId]);
  }
}
