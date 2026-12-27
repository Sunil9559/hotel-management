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
import {
  PAYMENT_METHODS,
  PURCHASE_UNITS,
  PaymentMethod,
  PurchaseInput,
  PurchaseUnit,
  RECORD_STATUSES,
  RecordStatus,
  SETTLEMENT_STATUSES,
  SettlementStatus,
} from '../../core/models';
import { PurchaseRepository } from '../../core/repositories/repositories';
import { FinanceStore } from '../../core/services/finance-store.service';
import { FinancialCalculationService } from '../../core/services/financial-calculation.service';
import { NotificationService } from '../../core/services/notification.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SelectOnFocusDirective } from '../../shared/directives/select-on-focus.directive';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { todayISO } from '../../shared/utilities/date.utils';
import { AppValidators, errorMessage } from '../../shared/utilities/form.utils';
import { fromPaise, toPaise } from '../../shared/utilities/money.utils';

@Component({
  selector: 'app-purchase-form',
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
    MoneyPipe,
  ],
  template: `
    <div class="page form-page">
      <app-page-header [title]="id ? 'Edit Food Purchase' : 'Add Food Purchase'" icon="shopping_basket" [breadcrumbs]="[{ label: 'Food Purchases', link: '/purchases' }, { label: id || 'New' }]"></app-page-header>

      @if (notFound()) {
        <div class="card">
          <app-empty-state icon="search_off" title="Purchase not found" message="It may have been deleted.">
            <a mat-flat-button color="primary" routerLink="/purchases">Back to purchases</a>
          </app-empty-state>
        </div>
      } @else {
        <form class="card" [formGroup]="form" (ngSubmit)="save()">
          <div class="form-section-title">Product</div>
          <div class="form-grid">
            <mat-form-field>
              <mat-label>Purchase date</mat-label>
              <input matInput type="date" formControlName="date" required />
              <mat-error>{{ err('date', 'Date') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Category</mat-label>
              <input matInput formControlName="category" [matAutocomplete]="catAuto" required />
              <mat-autocomplete #catAuto="matAutocomplete">
                @for (c of filtered(store.foodCategories(), value().category); track c) {
                  <mat-option [value]="c">{{ c }}</mat-option>
                }
              </mat-autocomplete>
              <mat-hint>Pick one or type a new category.</mat-hint>
              <mat-error>{{ err('category', 'Category') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Product name</mat-label>
              <input matInput formControlName="productName" [matAutocomplete]="prodAuto" required maxlength="100" />
              <mat-autocomplete #prodAuto="matAutocomplete">
                @for (p of filtered(store.productNames(), value().productName); track p) {
                  <mat-option [value]="p">{{ p }}</mat-option>
                }
              </mat-autocomplete>
              <mat-error>{{ err('productName', 'Product name') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Supplier name</mat-label>
              <input matInput formControlName="supplierName" [matAutocomplete]="supAuto" maxlength="100" />
              <mat-autocomplete #supAuto="matAutocomplete">
                @for (s of filtered(store.supplierNames(), value().supplierName); track s) {
                  <mat-option [value]="s">{{ s }}</mat-option>
                }
              </mat-autocomplete>
            </mat-form-field>
          </div>

          <div class="form-section-title">Quantity & price</div>
          <div class="form-grid">
            <mat-form-field>
              <mat-label>Quantity</mat-label>
              <input matInput type="number" min="0.001" step="any" formControlName="quantity" required appSelectOnFocus />
              <mat-error>{{ err('quantity', 'Quantity') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Unit</mat-label>
              <mat-select formControlName="unit">
                @for (u of units; track u.value) {
                  <mat-option [value]="u.value">{{ u.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Unit price (per {{ value().unit }})</mat-label>
              <span matTextPrefix>₹&nbsp;</span>
              <input matInput type="number" min="0" step="0.01" formControlName="unitPrice" required appSelectOnFocus />
              <mat-error>{{ err('unitPrice', 'Unit price') }}</mat-error>
            </mat-form-field>
          </div>
          <div class="computed-box">
            <span class="label">Total amount = Quantity × Unit price</span>
            <span class="value">{{ total() | money }}</span>
          </div>

          <div class="form-section-title">Payment</div>
          <div class="form-grid">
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
                  <mat-hint class="text-danger">Must be more than zero and less than the total.</mat-hint>
                }
              </mat-form-field>
            }
            <mat-form-field>
              <mat-label>Invoice number</mat-label>
              <input matInput formControlName="invoiceNumber" maxlength="50" />
            </mat-form-field>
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
            <a mat-stroked-button [routerLink]="id ? ['/purchases', id] : '/purchases'">Cancel</a>
            @if (!id) {
              <button mat-stroked-button color="primary" type="button" [disabled]="saving()" (click)="save(true)"><mat-icon>add</mat-icon> Save & add another</button>
            }
            <button mat-flat-button color="primary" type="submit" [disabled]="saving()">
              @if (saving()) {
                <mat-spinner diameter="18"></mat-spinner>
              } @else {
                <mat-icon>save</mat-icon>
              }
              {{ id ? 'Save changes' : 'Save purchase' }}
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
export class PurchaseFormComponent implements OnInit, HasUnsavedChanges {
  @Input() id?: string;

  private readonly fb = inject(FormBuilder);
  private readonly repo = inject(PurchaseRepository);
  private readonly calc = inject(FinancialCalculationService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly store = inject(FinanceStore);

  readonly units = PURCHASE_UNITS;
  readonly methods = PAYMENT_METHODS;
  readonly settlementStatuses = SETTLEMENT_STATUSES;
  readonly statuses = RECORD_STATUSES;
  readonly saving = signal(false);
  readonly notFound = signal(false);
  private saved = false;

  readonly form = this.fb.nonNullable.group({
    date: [todayISO(), [Validators.required, AppValidators.businessDate]],
    category: ['Vegetables', [Validators.required, Validators.maxLength(60)]],
    productName: ['', [Validators.required, Validators.maxLength(100)]],
    supplierName: ['', Validators.maxLength(100)],
    quantity: [null as number | null, [Validators.required, AppValidators.positiveAmount]],
    unit: ['KG' as PurchaseUnit],
    unitPrice: [null as number | null, [Validators.required, AppValidators.nonNegative, AppValidators.maxTwoDecimals]],
    paymentMethod: [this.store.settings().defaultPaymentMethod as PaymentMethod],
    paymentStatus: ['Paid' as SettlementStatus],
    amountPaid: [0 as number | null, [AppValidators.nonNegative, AppValidators.maxTwoDecimals]],
    invoiceNumber: ['', Validators.maxLength(50)],
    status: ['Active' as RecordStatus],
    description: ['', Validators.maxLength(200)],
    notes: ['', Validators.maxLength(1000)],
  });

  readonly value = signal(this.form.getRawValue());
  readonly total = computed(() => this.calc.lineTotal(Number(this.value().quantity) || 0, toPaise(this.value().unitPrice)));
  readonly partialInvalid = computed(() => {
    const paid = toPaise(this.value().amountPaid);
    return this.value().paymentStatus === 'Partially Paid' && !(paid > 0 && paid < this.total());
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.value.set(this.form.getRawValue()));
  }

  async ngOnInit(): Promise<void> {
    if (!this.id) return;
    const p = await this.repo.getById(this.id);
    if (!p) {
      this.notFound.set(true);
      return;
    }
    this.form.reset({ ...p, unitPrice: fromPaise(p.unitPrice), amountPaid: fromPaise(p.amountPaid) });
  }

  filtered(options: string[], term: string | null): string[] {
    const t = (term ?? '').toLowerCase();
    return options.filter((o) => o.toLowerCase().includes(t)).slice(0, 12);
  }

  err(name: 'date' | 'category' | 'productName' | 'quantity' | 'unitPrice', label: string): string {
    return errorMessage(this.form.controls[name], label);
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saved;
  }

  async save(addAnother = false): Promise<void> {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid || this.partialInvalid()) {
      this.notify.warning('Please fix the highlighted fields.');
      return;
    }
    const v = this.form.getRawValue();
    const total = this.total();
    if (total <= 0) {
      this.notify.warning('Total amount must be greater than zero.');
      return;
    }
    const amountPaid = v.paymentStatus === 'Paid' ? total : v.paymentStatus === 'Unpaid' ? 0 : toPaise(v.amountPaid);
    const input: PurchaseInput = {
      date: v.date,
      category: v.category.trim(),
      productName: v.productName.trim(),
      supplierName: v.supplierName.trim(),
      quantity: Number(v.quantity),
      unit: v.unit,
      unitPrice: toPaise(v.unitPrice),
      totalAmount: total,
      amountPaid,
      paymentMethod: v.paymentMethod,
      paymentStatus: v.paymentStatus,
      invoiceNumber: v.invoiceNumber.trim(),
      status: v.status,
      description: v.description.trim(),
      notes: v.notes.trim(),
    };
    this.saving.set(true);
    try {
      const saved = this.id ? await this.repo.update(this.id, input) : await this.repo.create(input);
      this.notify.success(this.id ? 'Purchase updated.' : 'Purchase added.');
      if (addAnother) {
        // Keep date, supplier, category and payment choices for fast data entry.
        this.form.reset({ ...v, productName: '', quantity: null, unitPrice: null, amountPaid: 0, invoiceNumber: v.invoiceNumber, description: '', notes: '' });
        this.form.markAsPristine();
      } else {
        this.saved = true;
        await this.router.navigate(['/purchases', saved.id]);
      }
    } catch (err) {
      this.notify.error('Could not save the purchase.', err);
    } finally {
      this.saving.set(false);
    }
  }
}
