import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ORDER_STATUSES, Order, PAYMENT_STATUSES } from '../../core/models';
import { ConfirmService } from '../../core/services/confirm.service';
import { FinanceStore } from '../../core/services/finance-store.service';
import { FinancialCalculationService } from '../../core/services/financial-calculation.service';
import { NotificationService } from '../../core/services/notification.service';
import { OrderService } from '../../core/services/order.service';
import { DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { ListFilterComponent } from '../../shared/components/list-filter/list-filter.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { EMPTY_LIST_FILTER, ListFilterValue, applyListFilter, isFilterActive } from '../../shared/utilities/filter.utils';
import { formatMoney } from '../../shared/utilities/money.utils';

@Component({
  selector: 'app-order-list',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, PageHeaderComponent, StatCardComponent, ListFilterComponent, DataTableComponent, MoneyPipe],
  template: `
    <div class="page">
      <app-page-header title="Orders" icon="receipt_long" subtitle="Daily customer orders. Only Completed orders are recognized as revenue.">
        <a mat-stroked-button routerLink="/sales"><mat-icon>point_of_sale</mat-icon> Sales overview</a>
        <a mat-flat-button color="primary" routerLink="/orders/new"><mat-icon>add</mat-icon> New Order</a>
      </app-page-header>

      <div class="stats-grid">
        <app-stat-card label="Total Orders" [value]="stats().total + ''" icon="receipt_long" tone="secondary" [hint]="scope()"></app-stat-card>
        <app-stat-card label="Completed" [value]="stats().completed + ''" icon="task_alt" tone="success" [hint]="scope()"></app-stat-card>
        <app-stat-card label="Open (Pending / Prep / Ready)" [value]="stats().open + ''" icon="pending_actions" tone="warning" [hint]="stats().pending + ' pending · ' + stats().inPreparation + ' in prep · ' + stats().ready + ' ready'"></app-stat-card>
        <app-stat-card label="Cancelled" [value]="stats().cancelled + ''" icon="cancel" tone="danger" [hint]="scope()"></app-stat-card>
        <app-stat-card label="Paid / Unpaid" [value]="stats().paid + ' / ' + stats().unpaid" icon="payments" tone="neutral" [hint]="stats().partiallyPaid + ' partially paid · ' + stats().refunded + ' refunded'"></app-stat-card>
        <app-stat-card label="Recognized Sales" [value]="fmt(revenue())" icon="trending_up" tone="success" [hint]="'Cash collected ' + fmt(cash())" tooltip="Completed orders minus refunds. Cash collected is money actually received."></app-stat-card>
      </div>

      <div class="card filter-card">
        <app-list-filter
          searchPlaceholder="Order ID, customer, phone, item…"
          statusLabel="Order status"
          [statuses]="orderStatuses"
          status2Label="Payment status"
          [statuses2]="paymentStatuses"
          (filterChange)="filter.set($event)"
        ></app-list-filter>
      </div>

      <div class="card flush">
        <div class="card-header">
          <h3>Order History</h3>
          <span class="muted">Billed (excl. cancelled): <strong>{{ billed() | money }}</strong></span>
        </div>
        <app-data-table
          [data]="rows()"
          [columns]="columns"
          [loading]="store.loading()"
          [rowLink]="rowLink"
          emptyIcon="receipt_long"
          emptyTitle="No orders found"
          emptyMessage="Create an order to start tracking sales."
          (view)="router.navigate(['/orders', $event.id])"
          (edit)="router.navigate(['/orders', $event.id, 'edit'])"
          (delete)="remove($event)"
        >
          <a empty-actions mat-flat-button color="primary" routerLink="/orders/new"><mat-icon>add</mat-icon> New Order</a>
        </app-data-table>
      </div>
    </div>
  `,
})
export class OrderListComponent {
  readonly store = inject(FinanceStore);
  readonly router = inject(Router);
  private readonly calc = inject(FinancialCalculationService);
  private readonly orders = inject(OrderService);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);

  readonly orderStatuses = ORDER_STATUSES as string[];
  readonly paymentStatuses = PAYMENT_STATUSES as string[];
  readonly filter = signal<ListFilterValue>(EMPTY_LIST_FILTER);
  readonly rowLink = (r: Order) => ['/orders', r.id];

  readonly columns: TableColumn<Order>[] = [
    { key: 'id', label: 'Order ID', type: 'link', value: (r) => r.id },
    { key: 'date', label: 'Date', type: 'date', value: (r) => r.date },
    { key: 'customer', label: 'Customer', value: (r) => r.customerName || 'Walk-in', sub: (r) => r.customerPhone, hideOnMobile: true },
    { key: 'items', label: 'Items', type: 'number', value: (r) => r.items.length, hideOnMobile: true },
    { key: 'status', label: 'Status', type: 'badge', value: (r) => r.status },
    { key: 'paymentStatus', label: 'Payment', type: 'badge', value: (r) => r.paymentStatus, hideOnMobile: true },
    { key: 'amountPaid', label: 'Paid', type: 'money', value: (r) => r.amountPaid - r.refundAmount, hideOnMobile: true },
    { key: 'total', label: 'Total', type: 'money', value: (r) => r.total, cellClass: (r) => (r.status === 'Cancelled' ? 'muted' : '') },
  ];

  readonly rows = computed(() =>
    applyListFilter(
      this.store.orders(),
      this.filter(),
      {
        date: (r) => r.date,
        amount: (r) => r.total,
        status: (r) => r.status,
        status2: (r) => r.paymentStatus,
        search: (r) => [r.id, r.customerName, r.customerPhone, r.notes, ...r.items.map((i) => i.name)],
      },
      this.store.settings().financialYearStartMonth,
    ),
  );

  readonly scope = computed(() => (isFilterActive(this.filter()) ? 'Matching filters' : 'All time'));
  readonly stats = computed(() => this.calc.orderStats(this.rows(), this.store.revenueRules()));
  readonly revenue = computed(() => this.calc.totalRevenue(this.rows(), this.store.revenueRules()));
  readonly cash = computed(() => this.calc.cashCollected(this.rows()));
  readonly billed = computed(() => this.calc.grossSales(this.rows()));

  fmt(paise: number): string {
    return formatMoney(paise, { currency: this.store.settings().currency });
  }

  async remove(order: Order): Promise<void> {
    const ok = await this.confirm.confirmDelete(
      `order ${order.id}`,
      `The order (${this.fmt(order.total)}) and its items and ledger entries will be permanently removed. Revenue and reports will be recalculated.\n\nTip: to keep history, set the status to Cancelled instead.`,
    );
    if (!ok) return;
    try {
      await this.orders.delete(order.id);
      this.notify.success('Order deleted.');
    } catch (err) {
      this.notify.error('Could not delete the order.', err);
    }
  }
}
