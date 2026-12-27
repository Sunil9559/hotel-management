import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { HasUnsavedChanges } from '../../core/guards/unsaved-changes.guard';
import { INVESTMENT_TYPES, InvestmentInput, InvestmentType, PAYMENT_METHODS, PaymentMethod, RECORD_STATUSES, RecordStatus } from '../../core/models';
import { InvestmentRepository } from '../../core/repositories/repositories';
import { FinanceStore } from '../../core/services/finance-store.service';
import { NotificationService } from '../../core/services/notification.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SelectOnFocusDirective } from '../../shared/directives/select-on-focus.directive';
import { todayISO } from '../../shared/utilities/date.utils';
import { AppValidators, errorMessage } from '../../shared/utilities/form.utils';
import { fromPaise, toPaise } from '../../shared/utilities/money.utils';

@Component({
  selector: 'app-investment-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    PageHeaderComponent,
    EmptyStateComponent,
    SelectOnFocusDirective,
  ],
  template: `
    <div class="page form-page">
      <app-page-header
        [title]="id ? 'Edit Investment' : 'Add Investment'"
        icon="account_balance"
        [breadcrumbs]="[{ label: 'Investments', link: '/investments' }, { label: id ? id : 'New' }]"
      ></app-page-header>

      @if (notFound()) {
        <div class="card">
          <app-empty-state icon="search_off" title="Investment not found" message="It may have been deleted.">
            <a mat-flat-button color="primary" routerLink="/investments">Back to investments</a>
          </app-empty-state>
        </div>
      } @else {
        <form class="card" [formGroup]="form" (ngSubmit)="save()">
          <div class="notice mb-20">
            <mat-icon>info</mat-icon>
            <span>Investments are capital, not income. They increase total investment and cash, but never revenue or profit.</span>
          </div>

          <div class="form-grid">
            <mat-form-field>
              <mat-label>Investment date</mat-label>
              <input matInput type="date" formControlName="date" required />
              <mat-error>{{ err('date', 'Date') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Investor name</mat-label>
              <input matInput formControlName="investorName" required maxlength="100" />
              <mat-error>{{ err('investorName', 'Investor name') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Investment type</mat-label>
              <mat-select formControlName="type" required>
                @for (t of types; track t) {
                  <mat-option [value]="t">{{ t }}</mat-option>
                }
              </mat-select>
              <mat-error>{{ err('type', 'Type') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Amount</mat-label>
              <span matTextPrefix>₹&nbsp;</span>
              <input matInput type="number" min="0.01" step="0.01" formControlName="amount" required appSelectOnFocus />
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
            <mat-form-field>
              <mat-label>Record status</mat-label>
              <mat-select formControlName="status">
                @for (s of statuses; track s) {
                  <mat-option [value]="s">{{ s }}</mat-option>
                }
              </mat-select>
              <mat-hint>"Void" keeps the record but excludes it from totals.</mat-hint>
            </mat-form-field>
            <mat-form-field class="full">
              <mat-label>Description</mat-label>
              <input matInput formControlName="description" maxlength="200" />
            </mat-form-field>
            <mat-form-field class="full">
              <mat-label>Notes</mat-label>
              <textarea matInput rows="3" formControlName="notes" maxlength="1000"></textarea>
            </mat-form-field>
          </div>

          <div class="form-actions">
            <a mat-stroked-button [routerLink]="id ? ['/investments', id] : '/investments'">Cancel</a>
            <button mat-flat-button color="primary" type="submit" [disabled]="saving()">
              @if (saving()) {
                <mat-spinner diameter="18"></mat-spinner>
              } @else {
                <mat-icon>save</mat-icon>
              }
              {{ id ? 'Save changes' : 'Save investment' }}
            </button>
          </div>
        </form>
      }
    </div>
  `,
  styles: [
    `
      .form-page {
        max-width: 960px;
      }
      mat-spinner {
        display: inline-block;
        margin-right: 6px;
      }
    `,
  ],
})
export class InvestmentFormComponent implements OnInit, HasUnsavedChanges {
  /** Route param (edit mode). */
  @Input() id?: string;

  private readonly fb = inject(FormBuilder);
  private readonly repo = inject(InvestmentRepository);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);
  private readonly store = inject(FinanceStore);

  readonly types = INVESTMENT_TYPES;
  readonly methods = PAYMENT_METHODS;
  readonly statuses = RECORD_STATUSES;
  readonly saving = signal(false);
  readonly notFound = signal(false);
  private saved = false;

  readonly form = this.fb.nonNullable.group({
    date: [todayISO(), [Validators.required, AppValidators.businessDate]],
    investorName: ['', [Validators.required, Validators.maxLength(100)]],
    type: ['Initial Investment' as InvestmentType, Validators.required],
    amount: [null as number | null, [Validators.required, AppValidators.positiveAmount, AppValidators.maxTwoDecimals, Validators.max(1_000_000_000)]],
    paymentMethod: [this.store.settings().defaultPaymentMethod as PaymentMethod],
    status: ['Active' as RecordStatus],
    description: ['', Validators.maxLength(200)],
    notes: ['', Validators.maxLength(1000)],
  });

  async ngOnInit(): Promise<void> {
    if (!this.id) {
      if (!this.store.investments().length) this.form.controls.type.setValue('Initial Investment');
      else this.form.controls.type.setValue('Additional Capital');
      return;
    }
    const existing = await this.repo.getById(this.id);
    if (!existing) {
      this.notFound.set(true);
      return;
    }
    this.form.reset({ ...existing, amount: fromPaise(existing.amount) });
  }

  err(name: keyof typeof this.form.controls, label: string): string {
    return errorMessage(this.form.controls[name], label);
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saved;
  }

  async save(): Promise<void> {
    if (this.saving()) return; // prevents double submission
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.notify.warning('Please fix the highlighted fields.');
      return;
    }
    const v = this.form.getRawValue();
    const input: InvestmentInput = {
      date: v.date,
      investorName: v.investorName.trim(),
      type: v.type,
      amount: toPaise(v.amount),
      paymentMethod: v.paymentMethod,
      status: v.status,
      description: v.description.trim(),
      notes: v.notes.trim(),
    };
    this.saving.set(true);
    try {
      const saved = this.id ? await this.repo.update(this.id, input) : await this.repo.create(input);
      this.saved = true;
      this.notify.success(this.id ? 'Investment updated.' : 'Investment added.');
      await this.router.navigate(['/investments', saved.id]);
    } catch (err) {
      this.notify.error('Could not save the investment.', err);
    } finally {
      this.saving.set(false);
    }
  }
}
