import { Component, DestroyRef, Input, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { HasUnsavedChanges } from '../../core/guards/unsaved-changes.guard';
import { ORDER_STATUSES, OrderDraft, OrderStatus, PAYMENT_METHODS, PAYMENT_STATUSES, PaymentMethod, PaymentStatus } from '../../core/models';
import { OrderRepository } from '../../core/repositories/repositories';
import { FinanceStore } from '../../core/services/finance-store.service';
import { FinancialCalculationService } from '../../core/services/financial-calculation.service';
import { NotificationService } from '../../core/services/notification.service';
import { OrderService, ValidationError } from '../../core/services/order.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SelectOnFocusDirective } from '../../shared/directives/select-on-focus.directive';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { todayISO } from '../../shared/utilities/date.utils';
import { AppValidators, errorMessage } from '../../shared/utilities/form.utils';
import { fromPaise, toPaise } from '../../shared/utilities/money.utils';

type ItemGroup = FormGroup<{
  name: FormControl<string>;
  quantity: FormControl<number | null>;
  unitPrice: FormControl<number | null>;
}>;

@Component({
  selector: 'app-order-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatAutocompleteModule,
    MatProgressSpinnerModule,
    PageHeaderComponent,
    EmptyStateComponent,
    SelectOnFocusDirective,
    MoneyPipe,
  ],
  template: `
    <div class="page form-page">
      <app-page-header [title]="id ? 'Edit Order' : 'New Order'" icon="receipt_long" [breadcrumbs]="[{ label: 'Orders', link: '/orders' }, { label: id || 'New' }]"></app-page-header>

      @if (notFound()) {
        <div class="card">
          <app-empty-state icon="search_off" title="Order not found" message="It may have been deleted.">
            <a mat-flat-button color="primary" routerLink="/orders">Back to orders</a>
          </app-empty-state>
        </div>
      } @else {
        <form [formGroup]="form" (ngSubmit)="save()" class="layout">
          <div class="main-col">
            <div class="card mb-16">
              <div class="form-section-title">Customer & order</div>
              <div class="form-grid">
                <mat-form-field>
                  <mat-label>Order date</mat-label>
                  <input matInput type="date" formControlName="date" required />
                  <mat-error>{{ err('date', 'Date') }}</mat-error>
                </mat-form-field>
                <mat-form-field>
                  <mat-label>Customer name (optional)</mat-label>
                  <input matInput formControlName="customerName" maxlength="100" />
                </mat-form-field>
                <mat-form-field>
                  <mat-label>Customer phone (optional)</mat-label>
                  <input matInput formControlName="customerPhone" maxlength="16" inputmode="tel" />
                  <mat-error>{{ err('customerPhone', 'Phone') }}</mat-error>
                </mat-form-field>
                <mat-form-field>
                  <mat-label>Order status</mat-label>
                  <mat-select formControlName="status">
                    @for (s of orderStatuses; track s) {
                      <mat-option [value]="s">{{ s }}</mat-option>
                    }
                  </mat-select>
                  <mat-hint>Only Completed orders count as revenue.</mat-hint>
                </mat-form-field>
              </div>
            </div>

            <div class="card mb-16">
              <div class="card-header">
                <h3>Order items</h3>
                <button mat-stroked-button type="button" (click)="addItem()"><mat-icon>add</mat-icon> Add item</button>
              </div>
              <div formArrayName="items" class="items">
                @for (item of items.controls; track item; let i = $index) {
                  <div class="item-row" [formGroupName]="i">
                    <span class="line-no">{{ i + 1 }}</span>
                    <mat-form-field class="item-name" subscriptSizing="dynamic">
                      <mat-label>Item name</mat-label>
                      <input matInput formControlName="name" [matAutocomplete]="auto" (blur)="fillPrice(i)" />
                      <mat-autocomplete #auto="matAutocomplete" (optionSelected)="fillPrice(i)">
                        @for (n of suggestions(item.controls.name.value); track n) {
                          <mat-option [value]="n">{{ n }}</mat-option>
                        }
                      </mat-autocomplete>
                    </mat-form-field>
                    <mat-form-field class="qty" subscriptSizing="dynamic">
                      <mat-label>Qty</mat-label>
                      <input matInput type="number" min="0.01" step="any" formControlName="quantity" appSelectOnFocus />
                    </mat-form-field>
                    <mat-form-field class="price" subscriptSizing="dynamic">
                      <mat-label>Unit price</mat-label>
                      <span matTextPrefix>₹&nbsp;</span>
                      <input matInput type="number" min="0" step="0.01" formControlName="unitPrice" appSelectOnFocus />
                    </mat-form-field>
                    <div class="line-total">{{ totals().lineTotals[i] | money }}</div>
                    <button mat-icon-button type="button" (click)="removeItem(i)" [disabled]="items.length === 1" matTooltip="Remove item">
                      <mat-icon>close</mat-icon>
                    </button>
                    @if (item.touched && item.invalid) {
                      <div class="item-error">
                        @if (item.controls.name.invalid) {
                          Item name is required.
                        }
                        @if (item.controls.quantity.invalid) {
                          Quantity must be greater than zero.
                        }
                        @if (item.controls.unitPrice.invalid) {
                          Unit price cannot be negative.
                        }
                      </div>
                    }
                  </div>
                }
              </div>
            </div>

            <div class="card">
              <mat-form-field class="w-100">
                <mat-label>Notes</mat-label>
                <textarea matInput rows="2" formControlName="notes" maxlength="1000"></textarea>
              </mat-form-field>
            </div>
          </div>

          <aside class="side-col">
            <div class="card summary">
              <h3>Bill summary</h3>
              <div class="row"><span>Subtotal</span><span class="num">{{ totals().subtotal | money }}</span></div>
              <mat-form-field subscriptSizing="dynamic" class="w-100">
                <mat-label>Discount</mat-label>
                <span matTextPrefix>₹&nbsp;</span>
                <input matInput type="number" min="0" step="0.01" formControlName="discount" appSelectOnFocus />
              </mat-form-field>
              @if (discountTooHigh()) {
                <div class="field-error">Discount cannot exceed the subtotal.</div>
              }
              <mat-form-field subscriptSizing="dynamic" class="w-100 mt-8">
                <mat-label>Tax %</mat-label>
                <input matInput type="number" min="0" max="100" step="0.01" formControlName="taxPercent" appSelectOnFocus />
              </mat-form-field>
              <div class="row"><span>Tax</span><span class="num">{{ totals().taxAmount | money }}</span></div>
              <div class="row total"><span>Final amount</span><span class="num">{{ totals().total | money }}</span></div>

              <div class="form-section-title mt-16">Payment</div>
              <mat-form-field subscriptSizing="dynamic" class="w-100">
                <mat-label>Payment method</mat-label>
                <mat-select formControlName="paymentMethod">
                  @for (m of methods; track m) {
                    <mat-option [value]="m">{{ m }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field subscriptSizing="dynamic" class="w-100 mt-8">
                <mat-label>Payment status</mat-label>
                <mat-select formControlName="paymentStatus">
                  @for (s of paymentStatuses; track s) {
                    <mat-option [value]="s">{{ s }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field subscriptSizing="dynamic" class="w-100 mt-8">
                <mat-label>Amount paid</mat-label>
                <span matTextPrefix>₹&nbsp;</span>
                <input matInput type="number" min="0" step="0.01" formControlName="amountPaid" appSelectOnFocus />
              </mat-form-field>
              @if (showRefund()) {
                <mat-form-field subscriptSizing="dynamic" class="w-100 mt-8">
                  <mat-label>Refund amount</mat-label>
                  <span matTextPrefix>₹&nbsp;</span>
                  <input matInput type="number" min="0" step="0.01" formControlName="refundAmount" appSelectOnFocus />
                </mat-form-field>
              } @else {
                <button mat-button type="button" class="mt-8" (click)="refundOpen.set(true)"><mat-icon>undo</mat-icon> Record a refund</button>
              }
              <div class="row"><span>Balance due</span><span class="num" [class.text-danger]="balance() > 0">{{ balance() | money }}</span></div>
              @if (autoPaidNotice()) {
                <div class="notice mt-8"><mat-icon>bolt</mat-icon><span>Settings will mark this order fully paid when completed.</span></div>
              }
            </div>

            @if (problems().length) {
              <div class="form-errors mt-16">
                <strong>Please fix:</strong>
                <ul>
                  @for (p of problems(); track p) {
                    <li>{{ p }}</li>
                  }
                </ul>
              </div>
            }

            <div class="form-actions">
              <a mat-stroked-button [routerLink]="id ? ['/orders', id] : '/orders'">Cancel</a>
              <button mat-flat-button color="primary" type="submit" [disabled]="saving()">
                @if (saving()) {
                  <mat-spinner diameter="18"></mat-spinner>
                } @else {
                  <mat-icon>save</mat-icon>
                }
                {{ id ? 'Save changes' : 'Create order' }}
              </button>
            </div>
          </aside>
        </form>
      }
    </div>
  `,
  styles: [
    `
      .form-page {
        max-width: 1240px;
      }
      .layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 340px;
        gap: 16px;
        align-items: start;
      }
      @media (max-width: 1000px) {
        .layout {
          grid-template-columns: minmax(0, 1fr);
        }
      }
      .items {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .item-row {
        display: grid;
        grid-template-columns: 24px minmax(160px, 1fr) 90px 140px 110px 40px;
        gap: 10px;
        align-items: center;
      }
      .line-no {
        color: var(--text-muted);
        font-weight: 600;
        text-align: center;
      }
      .line-total {
        text-align: right;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .item-error {
        grid-column: 2 / -1;
        color: var(--danger);
        font-size: 0.78rem;
        margin-top: -4px;
      }
      @media (max-width: 700px) {
        .item-row {
          grid-template-columns: 1fr 1fr;
          padding-bottom: 10px;
          border-bottom: 1px dashed var(--border);
        }
        .line-no {
          display: none;
        }
        .item-name {
          grid-column: 1 / -1;
        }
        .line-total {
          text-align: left;
        }
        .item-error {
          grid-column: 1 / -1;
        }
      }
      .summary {
        position: sticky;
        top: 80px;
      }
      .summary h3 {
        margin: 0 0 12px;
      }
      .row {
        display: flex;
        justify-content: space-between;
        padding: 8px 0;
        font-size: 0.9rem;
      }
      .row.total {
        border-top: 1px solid var(--border);
        margin-top: 6px;
        font-size: 1.15rem;
        font-weight: 800;
      }
      .w-100 {
        width: 100%;
      }
      .mt-8 {
        margin-top: 8px;
      }
      .field-error {
        color: var(--danger);
        font-size: 0.78rem;
        margin-top: 4px;
      }
      mat-spinner {
        display: inline-block;
        margin-right: 6px;
      }
    `,
  ],
})
export class OrderFormComponent implements OnInit, HasUnsavedChanges {
  @Input() id?: string;

  private readonly fb = inject(FormBuilder);
  private readonly repo = inject(OrderRepository);
  private readonly orderService = inject(OrderService);
  private readonly calc = inject(FinancialCalculationService);
  private readonly store = inject(FinanceStore);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly orderStatuses = ORDER_STATUSES;
  readonly paymentStatuses = PAYMENT_STATUSES;
  readonly methods = PAYMENT_METHODS;
  readonly saving = signal(false);
  readonly notFound = signal(false);
  readonly problems = signal<string[]>([]);
  readonly refundOpen = signal(false);
  private saved = false;
  private syncing = false;

  readonly form = this.fb.nonNullable.group({
    date: [todayISO(), [Validators.required, AppValidators.businessDate]],
    customerName: ['', Validators.maxLength(100)],
    customerPhone: ['', AppValidators.phone],
    status: ['Pending' as OrderStatus],
    items: this.fb.array<ItemGroup>([]),
    discount: [0 as number | null, [AppValidators.nonNegative, AppValidators.maxTwoDecimals]],
    taxPercent: [this.store.settings().taxPercent as number | null, [Validators.min(0), Validators.max(100)]],
    paymentMethod: [this.store.settings().defaultPaymentMethod as PaymentMethod],
    paymentStatus: ['Unpaid' as PaymentStatus],
    amountPaid: [0 as number | null, [AppValidators.nonNegative, AppValidators.maxTwoDecimals]],
    refundAmount: [0 as number | null, [AppValidators.nonNegative, AppValidators.maxTwoDecimals]],
    notes: ['', Validators.maxLength(1000)],
  });

  get items(): FormArray<ItemGroup> {
    return this.form.controls.items;
  }

  /** Form value as a signal so totals recompute live. */
  private readonly value = signal(this.form.getRawValue());

  readonly totals = computed(() => {
    const v = this.value();
    return this.calc.calculateOrderTotals(
      v.items.map((i) => ({ name: i.name, quantity: Number(i.quantity) || 0, unitPrice: toPaise(i.unitPrice) })),
      toPaise(v.discount),
      Number(v.taxPercent) || 0,
    );
  });
  readonly discountTooHigh = computed(() => toPaise(this.value().discount) > this.totals().subtotal);
  readonly balance = computed(() => Math.max(0, this.totals().total - toPaise(this.value().amountPaid)));
  readonly showRefund = computed(() => this.refundOpen() || toPaise(this.value().refundAmount) > 0 || this.value().paymentStatus === 'Refunded');
  readonly autoPaidNotice = computed(
    () => this.store.settings().autoMarkPaidOnCompletion && this.value().status === 'Completed' && this.value().paymentStatus !== 'Paid' && this.value().paymentStatus !== 'Refunded',
  );

  /** Previously sold item names with their latest unit price, for autocomplete. */
  private readonly knownItems = computed(() => {
    const map = new Map<string, number>();
    const orders = [...this.store.orders()].sort((a, b) => a.date.localeCompare(b.date));
    for (const o of orders) for (const i of o.items) map.set(i.name, i.unitPrice);
    return map;
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.value.set(this.form.getRawValue());
      this.problems.set([]);
    });
    this.form.controls.paymentStatus.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((s) => this.syncPayment(s));
  }

  async ngOnInit(): Promise<void> {
    if (!this.id) {
      this.addItem();
      this.value.set(this.form.getRawValue());
      return;
    }
    const order = await this.repo.getById(this.id);
    if (!order) {
      this.notFound.set(true);
      return;
    }
    this.syncing = true;
    this.items.clear();
    order.items.forEach((i) => this.items.push(this.itemGroup(i.name, i.quantity, fromPaise(i.unitPrice))));
    this.form.reset({
      date: order.date,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      status: order.status,
      discount: fromPaise(order.discount),
      taxPercent: order.taxPercent,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      amountPaid: fromPaise(order.amountPaid),
      refundAmount: fromPaise(order.refundAmount),
      notes: order.notes,
    });
    this.syncing = false;
    this.value.set(this.form.getRawValue());
  }

  private itemGroup(name = '', quantity: number | null = 1, unitPrice: number | null = null): ItemGroup {
    return this.fb.nonNullable.group({
      name: [name, [Validators.required, Validators.maxLength(100)]],
      quantity: [quantity, [Validators.required, AppValidators.positiveAmount]],
      unitPrice: [unitPrice, [Validators.required, AppValidators.nonNegative, AppValidators.maxTwoDecimals]],
    }) as ItemGroup;
  }

  addItem(): void {
    this.items.push(this.itemGroup());
    this.form.markAsDirty();
  }

  removeItem(index: number): void {
    if (this.items.length > 1) {
      this.items.removeAt(index);
      this.form.markAsDirty();
    }
  }

  suggestions(term: string): string[] {
    const t = (term ?? '').toLowerCase();
    return [...this.knownItems().keys()].filter((n) => n.toLowerCase().includes(t)).slice(0, 8);
  }

  /** Pre-fills the unit price from the last sale of the same item (only when empty). */
  fillPrice(index: number): void {
    const group = this.items.at(index);
    const known = this.knownItems().get(group.controls.name.value.trim());
    if (known !== undefined && (group.controls.unitPrice.value === null || group.controls.unitPrice.value === 0)) {
      group.controls.unitPrice.setValue(fromPaise(known));
    }
  }

  /** Keeps amount paid consistent with the chosen payment status. */
  private syncPayment(status: PaymentStatus): void {
    if (this.syncing) return;
    const total = fromPaise(this.totals().total);
    if (status === 'Paid') this.form.controls.amountPaid.setValue(total);
    if (status === 'Unpaid') {
      this.form.controls.amountPaid.setValue(0);
      this.form.controls.refundAmount.setValue(0);
    }
    if (status === 'Refunded') {
      this.refundOpen.set(true);
      if (!this.form.controls.refundAmount.value) this.form.controls.refundAmount.setValue(this.form.controls.amountPaid.value ?? 0);
    }
  }

  err(name: 'date' | 'customerPhone', label: string): string {
    return errorMessage(this.form.controls[name], label);
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saved;
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid || this.discountTooHigh()) {
      this.notify.warning('Please fix the highlighted fields.');
      return;
    }
    const v = this.form.getRawValue();
    // "Paid" always means the full final total, even if items changed after choosing it.
    const amountPaid = v.paymentStatus === 'Paid' ? this.totals().total : toPaise(v.amountPaid);
    const draft: OrderDraft = {
      date: v.date,
      customerName: v.customerName,
      customerPhone: v.customerPhone,
      status: v.status,
      items: v.items.map((i) => ({ name: i.name, quantity: Number(i.quantity), unitPrice: toPaise(i.unitPrice) })),
      discount: toPaise(v.discount),
      taxPercent: Number(v.taxPercent) || 0,
      paymentMethod: v.paymentMethod,
      paymentStatus: v.paymentStatus,
      amountPaid,
      refundAmount: toPaise(v.refundAmount),
      notes: v.notes,
    };
    this.saving.set(true);
    try {
      const saved = this.id ? await this.orderService.update(this.id, draft) : await this.orderService.create(draft);
      this.saved = true;
      this.notify.success(this.id ? 'Order updated.' : `Order ${saved.id} created.`);
      await this.router.navigate(['/orders', saved.id]);
    } catch (err) {
      if (err instanceof ValidationError) {
        this.problems.set(err.problems);
        this.notify.warning('The order has validation problems.');
      } else {
        this.notify.error('Could not save the order.', err);
      }
    } finally {
      this.saving.set(false);
    }
  }
}
