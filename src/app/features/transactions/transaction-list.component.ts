import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { FinancialTransaction, PAYMENT_METHODS, TRANSACTION_TYPES } from '../../core/models';
import { TransactionRepository } from '../../core/repositories/repositories';
import { ConfirmService } from '../../core/services/confirm.service';
import { FinanceStore } from '../../core/services/finance-store.service';
import { FinancialCalculationService } from '../../core/services/financial-calculation.service';
import { NotificationService } from '../../core/services/notification.service';
import { DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { ListFilterComponent } from '../../shared/components/list-filter/list-filter.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { EMPTY_LIST_FILTER, ListFilterValue, applyListFilter, isFilterActive } from '../../shared/utilities/filter.utils';
import { formatMoney, sumPaise } from '../../shared/utilities/money.utils';
import { ManualTransactionDialogComponent, TransactionDetailDialogComponent } from './transaction-dialogs.component';

@Component({
  selector: 'app-transaction-list',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, PageHeaderComponent, StatCardComponent, ListFilterComponent, DataTableComponent],
  template: `
    <div class="page">
      <app-page-header title="Financial Transactions" icon="swap_horiz" subtitle="Central ledger. Every investment, sale, refund, purchase and expense appears here, linked to its source record.">
        <button mat-flat-button color="primary" (click)="openManual()"><mat-icon>add</mat-icon> Other Income / Payment</button>
      </app-page-header>

      <div class="stats-grid">
        <app-stat-card label="Cash In" [value]="fmt(flow().inflow)" icon="south_west" tone="success" [hint]="scope()" tooltip="Settled credits: customer payments, other income."></app-stat-card>
        <app-stat-card label="Cash Out" [value]="fmt(flow().outflow)" icon="north_east" tone="danger" [hint]="scope()" tooltip="Settled debits: investments made, purchases and expenses paid, refunds, other payments."></app-stat-card>
        <app-stat-card label="Net Cash Flow" [value]="fmt(flow().net)" icon="sync_alt" [tone]="flow().net >= 0 ? 'success' : 'danger'" [negative]="flow().net < 0" [hint]="scope()"></app-stat-card>
        <app-stat-card label="Net Cash Position" [value]="fmt(position())" icon="account_balance_wallet" tone="primary" hint="Opening balance + all cash movements" [negative]="position() < 0"></app-stat-card>
        <app-stat-card label="Gross Credits / Debits" [value]="fmt(gross().credit)" icon="balance" tone="neutral" [hint]="'Debits ' + fmt(gross().debit) + ' (billed, incl. unpaid)'"></app-stat-card>
      </div>

      <div class="card filter-card">
        <app-list-filter
          searchPlaceholder="Description, reference ID…"
          categoryLabel="Transaction type"
          [categories]="types"
          statusLabel="Payment method"
          [statuses]="methods"
          status2Label="Direction"
          [statuses2]="['Credit', 'Debit']"
          (filterChange)="filter.set($event)"
        ></app-list-filter>
      </div>

      <div class="card flush">
        <app-data-table
          [data]="rows()"
          [columns]="columns"
          [loading]="store.loading()"
          [canModify]="isManual"
          [pageSize]="25"
          emptyIcon="swap_horiz"
          emptyTitle="No transactions"
          emptyMessage="Ledger entries are created automatically when you record investments, orders, purchases and expenses."
          (view)="openDetail($event)"
          (edit)="openManual($event)"
          (delete)="remove($event)"
        ></app-data-table>
      </div>
    </div>
  `,
})
export class TransactionListComponent {
  readonly store = inject(FinanceStore);
  private readonly calc = inject(FinancialCalculationService);
  private readonly repo = inject(TransactionRepository);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);

  readonly types = TRANSACTION_TYPES as string[];
  readonly methods = PAYMENT_METHODS as string[];
  readonly filter = signal<ListFilterValue>(EMPTY_LIST_FILTER);
  readonly isManual = (t: FinancialTransaction) => t.sourceType === 'manual';

  readonly columns: TableColumn<FinancialTransaction>[] = [
    { key: 'date', label: 'Date', type: 'date', value: (t) => t.date },
    { key: 'id', label: 'Transaction', value: (t) => t.description, sub: (t) => (t.sourceId ? `Ref: ${t.sourceId}` : 'Manual entry') },
    { key: 'type', label: 'Type', type: 'badge', value: (t) => t.type },
    { key: 'paymentMethod', label: 'Method', value: (t) => t.paymentMethod, hideOnMobile: true },
    { key: 'paymentStatus', label: 'Status', type: 'badge', value: (t) => t.paymentStatus, hideOnMobile: true },
    { key: 'credit', label: 'Credit', type: 'money', value: (t) => t.credit, cellClass: (t) => (t.credit ? 'text-success' : 'muted') },
    { key: 'debit', label: 'Debit', type: 'money', value: (t) => t.debit, cellClass: (t) => (t.debit ? 'text-danger' : 'muted') },
    { key: 'settledAmount', label: 'Settled', type: 'money', value: (t) => t.settledAmount, hideOnMobile: true },
  ];

  readonly rows = computed(() =>
    applyListFilter(
      this.store.transactions(),
      this.filter(),
      {
        date: (t) => t.date,
        amount: (t) => t.credit || t.debit,
        category: (t) => t.type,
        status: (t) => t.paymentMethod,
        status2: (t) => (t.credit > 0 ? 'Credit' : 'Debit'),
        search: (t) => [t.id, t.description, t.sourceId, t.notes, t.type],
      },
      this.store.settings().financialYearStartMonth,
    ),
  );

  readonly scope = computed(() => (isFilterActive(this.filter()) ? 'Matching filters' : 'All time'));
  readonly flow = computed(() => this.calc.cashFlow(this.rows()));
  readonly gross = computed(() => ({ credit: sumPaise(this.rows().map((t) => t.credit)), debit: sumPaise(this.rows().map((t) => t.debit)) }));
  readonly position = computed(() => this.calc.netCashPosition(this.store.transactions(), this.store.settings().openingCashBalance));

  fmt(paise: number): string {
    return formatMoney(paise, { currency: this.store.settings().currency });
  }

  openManual(existing?: FinancialTransaction): void {
    this.dialog.open(ManualTransactionDialogComponent, { data: existing ?? null, width: '560px' });
  }

  openDetail(t: FinancialTransaction): void {
    this.dialog.open(TransactionDetailDialogComponent, { data: t, width: '640px' });
  }

  async remove(t: FinancialTransaction): Promise<void> {
    if (!(await this.confirm.confirmDelete('this manual entry', `"${t.description}" will be removed from the ledger and cash figures recalculated.`))) return;
    try {
      await this.repo.deleteManual(t.id);
      this.notify.success('Entry deleted.');
    } catch (err) {
      this.notify.error('Could not delete the entry.', err);
    }
  }
}
