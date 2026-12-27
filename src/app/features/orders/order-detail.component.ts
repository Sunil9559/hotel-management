import { Component, Input, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { Order, OrderStatus } from '../../core/models';
import { ConfirmService } from '../../core/services/confirm.service';
import { FinanceStore } from '../../core/services/finance-store.service';
import { FinancialCalculationService } from '../../core/services/financial-calculation.service';
import { NotificationService } from '../../core/services/notification.service';
import { OrderService, ValidationError } from '../../core/services/order.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LinkedTransactionsComponent } from '../../shared/components/linked-transactions/linked-transactions.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { AppDatePipe } from '../../shared/pipes/app-date.pipe';
import { MoneyPipe } from '../../shared/pipes/money.pipe';

const FLOW: OrderStatus[] = ['Pending', 'In Preparation', 'Ready', 'Completed'];

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, MatMenuModule, PageHeaderComponent, EmptyStateComponent, StatusBadgeComponent, LinkedTransactionsComponent, MoneyPipe, AppDatePipe],
  template: `
    <div class="page detail-page">
      <app-page-header title="Order Details" icon="receipt_long" [breadcrumbs]="[{ label: 'Orders', link: '/orders' }, { label: id }]">
        @if (order(); as o) {
          <button mat-stroked-button class="no-print" (click)="print()"><mat-icon>print</mat-icon> Print bill</button>
          <button mat-stroked-button class="no-print" [matMenuTriggerFor]="more"><mat-icon>more_horiz</mat-icon> More</button>
          <mat-menu #more="matMenu">
            @if (o.status !== 'Cancelled') {
              <button mat-menu-item (click)="setStatus(o, 'Cancelled')"><mat-icon>cancel</mat-icon> Cancel order</button>
            }
            @if (o.amountPaid > o.refundAmount) {
              <button mat-menu-item (click)="refund(o)"><mat-icon>undo</mat-icon> Refund in full</button>
            }
            <button mat-menu-item class="danger-item" (click)="remove(o)"><mat-icon>delete_outline</mat-icon> Delete order</button>
          </mat-menu>
          <a mat-flat-button color="primary" class="no-print" [routerLink]="['/orders', o.id, 'edit']"><mat-icon>edit</mat-icon> Edit</a>
        }
      </app-page-header>

      @if (order(); as o) {
        <div class="card mb-16 no-print">
          <div class="flow">
            @for (s of flow; track s; let i = $index) {
              <div class="step" [class.done]="stepIndex(o) >= i" [class.current]="o.status === s">
                <div class="dot">
                  @if (stepIndex(o) > i || o.status === 'Completed') {
                    <mat-icon>check</mat-icon>
                  } @else {
                    {{ i + 1 }}
                  }
                </div>
                <span>{{ s }}</span>
              </div>
              @if (i < flow.length - 1) {
                <div class="bar" [class.done]="stepIndex(o) > i"></div>
              }
            }
          </div>
          @if (o.status === 'Cancelled') {
            <div class="notice danger mt-16"><mat-icon>cancel</mat-icon><span>This order is cancelled and contributes no revenue.</span></div>
          }
          <div class="quick-actions">
            @if (nextStatus(o); as next) {
              <button mat-flat-button color="primary" [disabled]="busy()" (click)="setStatus(o, next)">
                <mat-icon>arrow_forward</mat-icon> Mark as {{ next }}
              </button>
            }
            @if (o.status !== 'Completed' && o.status !== 'Cancelled') {
              <button mat-stroked-button [disabled]="busy()" (click)="setStatus(o, 'Completed')"><mat-icon>task_alt</mat-icon> Complete now</button>
            }
            @if (o.status === 'Cancelled') {
              <button mat-stroked-button [disabled]="busy()" (click)="setStatus(o, 'Pending')"><mat-icon>restart_alt</mat-icon> Re-open</button>
            }
            @if (o.paymentStatus !== 'Paid' && o.paymentStatus !== 'Refunded' && o.status !== 'Cancelled') {
              <button mat-stroked-button [disabled]="busy()" (click)="markPaid(o)"><mat-icon>payments</mat-icon> Record full payment</button>
            }
          </div>
        </div>

        <div class="grid-3-1">
          <div class="card bill">
            <div class="bill-head">
              <div>
                <div class="hotel">{{ store.settings().hotelName }}</div>
                <div class="muted small">{{ store.settings().address }}</div>
                @if (store.settings().gstNumber) {
                  <div class="muted small">GSTIN: {{ store.settings().gstNumber }}</div>
                }
              </div>
              <div class="right">
                <div class="mono">{{ o.id }}</div>
                <div class="muted small">{{ o.date | appDate }}</div>
                <div class="badges">
                  <app-status-badge [status]="o.status"></app-status-badge>
                  <app-status-badge [status]="o.paymentStatus"></app-status-badge>
                </div>
              </div>
            </div>
            <div class="customer">
              <span class="muted">Customer:</span> {{ o.customerName || 'Walk-in customer' }}
              @if (o.customerPhone) {
                · {{ o.customerPhone }}
              }
            </div>
            <div class="table-scroll">
              <table class="simple-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Item</th>
                    <th class="end">Qty</th>
                    <th class="end">Unit price</th>
                    <th class="end">Total</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of o.items; track item.id) {
                    <tr>
                      <td>{{ item.lineNo }}</td>
                      <td>{{ item.name }}</td>
                      <td class="end">{{ item.quantity }}</td>
                      <td class="end">{{ item.unitPrice | money }}</td>
                      <td class="end">{{ item.total | money }}</td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr><td colspan="4" class="end">Subtotal</td><td class="end">{{ o.subtotal | money }}</td></tr>
                  @if (o.discount) {
                    <tr><td colspan="4" class="end">Discount</td><td class="end">− {{ o.discount | money }}</td></tr>
                  }
                  <tr><td colspan="4" class="end">Tax ({{ o.taxPercent }}%)</td><td class="end">{{ o.taxAmount | money }}</td></tr>
                  <tr class="grand"><td colspan="4" class="end">Final amount</td><td class="end">{{ o.total | money }}</td></tr>
                </tfoot>
              </table>
            </div>
            @if (o.notes) {
              <p class="muted small mt-16">Notes: {{ o.notes }}</p>
            }
          </div>

          <div class="side">
            <div class="card mb-16">
              <h3 class="side-title">Payment</h3>
              <div class="kv"><span>Method</span><span>{{ o.paymentMethod }}</span></div>
              <div class="kv"><span>Amount paid</span><span class="num">{{ o.amountPaid | money }}</span></div>
              @if (o.refundAmount) {
                <div class="kv"><span>Refunded</span><span class="num text-danger">− {{ o.refundAmount | money }}</span></div>
              }
              <div class="kv strong"><span>Net cash received</span><span class="num">{{ o.amountPaid - o.refundAmount | money }}</span></div>
              <div class="kv"><span>Balance due</span><span class="num" [class.text-danger]="balance(o) > 0">{{ balance(o) | money }}</span></div>
            </div>
            <div class="card mb-16">
              <h3 class="side-title">Revenue recognition</h3>
              @if (calc.isRevenueRecognized(o, store.revenueRules())) {
                <div class="hero-amount small-hero text-success">{{ calc.orderRevenue(o, store.revenueRules()) | money }}</div>
                <p class="muted small">Recognized as revenue{{ calc.refundDeducted(o, store.revenueRules()) ? ' (after refund)' : '' }}.</p>
              } @else {
                <div class="hero-amount small-hero muted">{{ 0 | money }}</div>
                <p class="muted small">
                  @if (o.status === 'Cancelled') {
                    Cancelled orders are never revenue.
                  } @else if (o.status !== 'Completed') {
                    Becomes revenue when the order is Completed.
                  } @else {
                    Settings require full payment before recognition.
                  }
                </p>
              }
            </div>
            <div class="card">
              <div class="kv"><span>Created</span><span>{{ o.createdAt | appDate: 'datetime' }}</span></div>
              <div class="kv"><span>Updated</span><span>{{ o.updatedAt | appDate: 'datetime' }}</span></div>
              @if (o.completedAt) {
                <div class="kv"><span>Completed</span><span>{{ o.completedAt | appDate: 'datetime' }}</span></div>
              }
            </div>
          </div>
        </div>

        <div class="mt-16 no-print"><app-linked-transactions [sourceId]="o.id"></app-linked-transactions></div>
      } @else if (!store.loading()) {
        <div class="card">
          <app-empty-state icon="search_off" title="Order not found" message="It may have been deleted.">
            <a mat-flat-button color="primary" routerLink="/orders">Back to orders</a>
          </app-empty-state>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .detail-page {
        max-width: 1200px;
      }
      .flow {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .step {
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--text-muted);
        font-size: 0.86rem;
        font-weight: 600;
      }
      .dot {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        background: var(--neutral-soft);
        font-size: 0.82rem;
      }
      .dot mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .step.done {
        color: var(--text);
      }
      .step.done .dot {
        background: var(--success);
        color: #fff;
      }
      .step.current .dot {
        box-shadow: 0 0 0 4px var(--success-soft);
      }
      .bar {
        flex: 1;
        min-width: 20px;
        height: 3px;
        border-radius: 2px;
        background: var(--neutral-soft);
      }
      .bar.done {
        background: var(--success);
      }
      .quick-actions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        margin-top: 16px;
      }
      .grid-3-1 {
        display: grid;
        grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
        gap: 16px;
        align-items: start;
      }
      @media (max-width: 900px) {
        .grid-3-1 {
          grid-template-columns: minmax(0, 1fr);
        }
      }
      .bill-head {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        margin-bottom: 14px;
      }
      .hotel {
        font-size: 1.1rem;
        font-weight: 800;
      }
      .right {
        text-align: right;
      }
      .badges {
        display: flex;
        gap: 6px;
        justify-content: flex-end;
        margin-top: 6px;
      }
      .small {
        font-size: 0.8rem;
      }
      .customer {
        padding: 10px 0 14px;
        border-top: 1px dashed var(--border);
        font-size: 0.9rem;
      }
      .side-title {
        margin: 0 0 10px;
        font-size: 1rem;
      }
      .kv {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        padding: 6px 0;
        font-size: 0.88rem;
      }
      .kv span:first-child {
        color: var(--text-muted);
      }
      .kv.strong {
        font-weight: 700;
        border-top: 1px solid var(--border);
        margin-top: 4px;
        padding-top: 10px;
      }
      .small-hero {
        font-size: 1.6rem;
      }
      .danger-item {
        color: var(--danger);
      }
    `,
  ],
})
export class OrderDetailComponent {
  private readonly recordId = signal('');
  @Input() set id(value: string) {
    this.recordId.set(value ?? '');
  }
  get id(): string {
    return this.recordId();
  }

  readonly store = inject(FinanceStore);
  readonly calc = inject(FinancialCalculationService);
  private readonly orders = inject(OrderService);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);
  private readonly router = inject(Router);

  readonly flow = FLOW;
  readonly busy = signal(false);
  readonly order = computed(() => this.store.orders().find((o) => o.id === this.recordId()));

  stepIndex(o: Order): number {
    return FLOW.indexOf(o.status);
  }

  nextStatus(o: Order): OrderStatus | null {
    const i = FLOW.indexOf(o.status);
    return i >= 0 && i < FLOW.length - 1 ? FLOW[i + 1] : null;
  }

  balance(o: Order): number {
    if (o.status === 'Cancelled' || o.paymentStatus === 'Refunded') return 0;
    return Math.max(0, o.total - o.amountPaid);
  }

  async setStatus(o: Order, status: OrderStatus): Promise<void> {
    if (status === 'Cancelled') {
      const ok = await this.confirm.confirm({
        title: 'Cancel this order?',
        message:
          o.amountPaid > o.refundAmount
            ? 'The order will no longer count as revenue. Money already collected stays recorded — use "Refund in full" if you return it.'
            : 'The order will no longer count as revenue.',
        confirmText: 'Cancel order',
        cancelText: 'Keep order',
        tone: 'warning',
      });
      if (!ok) return;
    }
    await this.run(() => this.orders.changeStatus(o, status), `Order marked as ${status}.`);
  }

  async markPaid(o: Order): Promise<void> {
    await this.run(() => this.orders.markPaid(o), 'Full payment recorded.');
  }

  async refund(o: Order): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Refund in full?',
      message: 'The full amount paid will be recorded as refunded. Cash and (for completed orders) revenue will be reduced.',
      confirmText: 'Refund',
      tone: 'warning',
    });
    if (ok) await this.run(() => this.orders.refundInFull(o), 'Refund recorded.');
  }

  async remove(o: Order): Promise<void> {
    if (!(await this.confirm.confirmDelete(`order ${o.id}`, 'The order, its items and its ledger entries will be permanently removed.'))) return;
    await this.run(async () => {
      await this.orders.delete(o.id);
      await this.router.navigate(['/orders']);
    }, 'Order deleted.');
  }

  print(): void {
    window.print();
  }

  private async run(action: () => Promise<unknown>, success: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await action();
      this.notify.success(success);
    } catch (err) {
      if (err instanceof ValidationError) this.notify.warning(err.problems.join(' '));
      else this.notify.error('The update failed.', err);
    } finally {
      this.busy.set(false);
    }
  }
}
