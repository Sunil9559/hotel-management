import { Component, DestroyRef, Input, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { HasUnsavedChanges } from '../../core/guards/unsaved-changes.guard';
import { ExpenseInput, PAYMENT_METHODS, PaymentMethod, RECORD_STATUSES, RecordStatus, SETTLEMENT_STATUSES, SettlementStatus } from '../../core/models';
import { ExpenseRepository } from '../../core/repositories/repositories';
import { FinanceStore } from '../../core/services/finance-store.service';
import { NotificationService } from '../../core/services/notification.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SelectOnFocusDirective } from '../../shared/directives/select-on-focus.directive';
import { todayISO } from '../../shared/utilities/date.utils';
import { AppValidators, errorMessage } from '../../shared/utilities/form.utils';
import { fromPaise, toPaise } from '../../shared/utilities/money.utils';

@Component({
  selector: 'app-expense-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    PageHeaderComponent,
    EmptyStateComponent,
    SelectOnFocusDirective,
  ],
  template: `
    <div class="page form-page">
      <app-page-header [title]="id ? 'Edit Expense' : 'Add Expense'" icon="payments" [breadcrumbs]="[{ label: 'Other Expenses', link: '/expenses' }, { label: id || 'New' }]"></app-page-header>

      @if (notFound()) {
        <div class="card">
          <app-empty-state icon="search_off" title="Expense not found" message="It may have been deleted.">
            <a mat-flat-button color="primary" routerLink="/expenses">Back to expenses</a>
          </app-empty-state>
        </div>
      } @else {
        <form class="card" [formGroup]="form" (ngSubmit)="save()">
          <div class="notice mb-20">
            <mat-icon>info</mat-icon>
            <span>Record kitchen raw materials under <a routerLink="/purchases/new">Food Purchases</a> instead, so food costs are not counted twice.</span>
          </div>
          <div class="form-grid">
            <mat-form-field>
              <mat-label>Expense date</mat-label>
              <input matInput type="date" formControlName="date" required />
              <mat-error>{{ err('date', 'Date') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Category</mat-label>
              <input matInput formControlName="category" [matAutocomplete]="catAuto" required />
              <mat-autocomplete #catAuto="matAutocomplete">
                @for (c of filtered(store.expenseCategories(), value().category); track c) {
                  <mat-option [value]="c">{{ c }}</mat-option>
                }
              </mat-autocomplete>
              <mat-hint>Pick one or type a new category.</mat-hint>
              <mat-error>{{ err('category', 'Category') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Expense title</mat-label>
              <input matInput formControlName="title" required maxlength="120" />
              <mat-error>{{ err('title', 'Title') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Amount</mat-label>
              <span matTextPrefix>₹&nbsp;</span>
              <input matInput type="number" min="0.01" step="0.01" formControlName="amount" required appSelectOnFocus />
              <mat-error>{{ err('amount', 'Amount') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Vendor / payee</mat-label>
              <input matInput formControlName="payee" maxlength="100" />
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
              <mat-label>Payment status</mat-label>
              <mat-select formControlName="paymentStatus">
                @for (s of settlementStatuses; track s) {
                  <mat-option [value]="s">{{ s }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            @if (value().paymentStatus === 'Partially Paid') {
              <mat-form-field>
                <mat-label>Amount paid so far</mat-label>
                <span matTextPrefix>₹&nbsp;</span>
                <input matInput type="number" min="0" step="0.01" formControlName="amountPaid" appSelectOnFocus />
                @if (partialInvalid()) {
                  <mat-hint class="text-danger">Must be more than zero and less than the amount.</mat-hint>
                }
              </mat-form-field>
            }
            <mat-form-field>
              <mat-label>Record status</mat-label>
              <mat-select formControlName="status">
                @for (s of statuses; track s) {
                  <mat-option [value]="s">{{ s }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field class="full">
              <mat-label>Description</mat-label>
              <input matInput formControlName="description" maxlength="200" />
            </mat-form-field>
            <mat-form-field class="full">
              <mat-label>Notes</mat-label>
              <textarea matInput rows="2" formControlName="notes" maxlength="1000"></textarea>
            </mat-form-field>
          </div>

          <div class="form-actions">
            <a mat-stroked-button [routerLink]="id ? ['/expenses', id] : '/expenses'">Cancel</a>
            <button mat-flat-button color="primary" type="submit" [disabled]="saving()">
              @if (saving()) {
                <mat-spinner diameter="18"></mat-spinner>
              } @else {
                <mat-icon>save</mat-icon>
              }
              {{ id ? 'Save changes' : 'Save expense' }}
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
export class ExpenseFormComponent implements OnInit, HasUnsavedChanges {
  @Input() id?: string;

  private readonly fb = inject(FormBuilder);
  private readonly repo = inject(ExpenseRepository);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly store = inject(FinanceStore);

  readonly methods = PAYMENT_METHODS;
  readonly settlementStatuses = SETTLEMENT_STATUSES;
  readonly statuses = RECORD_STATUSES;
  readonly saving = signal(false);
  readonly notFound = signal(false);
  private saved = false;

  readonly form = this.fb.nonNullable.group({
    date: [todayISO(), [Validators.required, AppValidators.businessDate]],
    category: ['', [Validators.required, Validators.maxLength(60)]],
    title: ['', [Validators.required, Validators.maxLength(120)]],
    amount: [null as number | null, [Validators.required, AppValidators.positiveAmount, AppValidators.maxTwoDecimals, Validators.max(1_000_000_000)]],
    payee: ['', Validators.maxLength(100)],
    paymentMethod: [this.store.settings().defaultPaymentMethod as PaymentMethod],
    paymentStatus: ['Paid' as SettlementStatus],
    amountPaid: [0 as number | null, [AppValidators.nonNegative, AppValidators.maxTwoDecimals]],
    status: ['Active' as RecordStatus],
    description: ['', Validators.maxLength(200)],
    notes: ['', Validators.maxLength(1000)],
  });

  readonly value = signal(this.form.getRawValue());
  readonly partialInvalid = computed(() => {
    const v = this.value();
    const paid = toPaise(v.amountPaid);
    return v.paymentStatus === 'Partially Paid' && !(paid > 0 && paid < toPaise(v.amount));
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.value.set(this.form.getRawValue()));
  }

  async ngOnInit(): Promise<void> {
    if (!this.id) return;
    const e = await this.repo.getById(this.id);
    if (!e) {
      this.notFound.set(true);
      return;
    }
    this.form.reset({ ...e, amount: fromPaise(e.amount), amountPaid: fromPaise(e.amountPaid) });
  }

  filtered(options: string[], term: string | null): string[] {
    const t = (term ?? '').toLowerCase();
    return options.filter((o) => o.toLowerCase().includes(t)).slice(0, 15);
  }

  err(name: 'date' | 'category' | 'title' | 'amount', label: string): string {
    return errorMessage(this.form.controls[name], label);
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saved;
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid || this.partialInvalid()) {
      this.notify.warning('Please fix the highlighted fields.');
      return;
    }
    const v = this.form.getRawValue();
    const amount = toPaise(v.amount);
    const input: ExpenseInput = {
      date: v.date,
      category: v.category.trim(),
      title: v.title.trim(),
      amount,
      amountPaid: v.paymentStatus === 'Paid' ? amount : v.paymentStatus === 'Unpaid' ? 0 : toPaise(v.amountPaid),
      payee: v.payee.trim(),
      paymentMethod: v.paymentMethod,
      paymentStatus: v.paymentStatus,
      status: v.status,
      description: v.description.trim(),
      notes: v.notes.trim(),
    };
    this.saving.set(true);
    try {
      const saved = this.id ? await this.repo.update(this.id, input) : await this.repo.create(input);
      this.saved = true;
      this.notify.success(this.id ? 'Expense updated.' : 'Expense added.');
      await this.router.navigate(['/expenses', saved.id]);
    } catch (err) {
      this.notify.error('Could not save the expense.', err);
    } finally {
      this.saving.set(false);
    }
  }
}
