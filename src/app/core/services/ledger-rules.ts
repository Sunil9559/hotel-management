import {
  Expense,
  FinancialTransaction,
  Investment,
  ManualTransactionInput,
  OrderHeader,
  Purchase,
  TransactionSource,
} from '../models';

/** A ledger line before timestamps are applied. */
export type LedgerLine = Omit<FinancialTransaction, 'createdAt' | 'updatedAt'>;

/**
 * Pure rules that turn a source record into its ledger lines.
 *
 * Line ids are deterministic (TXN-<sourceId>[-suffix]), so regenerating the
 * lines for a record always replaces, never duplicates. Voided records
 * produce no lines. These rules are storage-agnostic: a future backend can
 * apply the same rules server-side.
 */

/**
 * Investment is recorded from the owner's point of view: money leaves the
 * owner's pocket, so it is a debit (cash out). Sales then bring it back, and
 * `investmentRecovery()` measures how much has been recovered. Investment never
 * affects revenue, expenses or profit.
 */
export function ledgerForInvestment(i: Investment): LedgerLine[] {
  if (i.status === 'Void') return [];
  return [
    {
      id: `TXN-${i.id}`,
      date: i.date,
      type: 'Investment',
      sourceType: 'investment',
      sourceId: i.id,
      description: `${i.type} — ${i.investorName}`,
      credit: 0,
      debit: i.amount,
      settledAmount: i.amount,
      paymentMethod: i.paymentMethod,
      paymentStatus: 'Paid',
      notes: i.notes,
    },
  ];
}

export function ledgerForOrder(o: OrderHeader): LedgerLine[] {
  const lines: LedgerLine[] = [];
  const who = o.customerName ? ` — ${o.customerName}` : '';
  if (o.status !== 'Cancelled') {
    lines.push({
      id: `TXN-${o.id}-SALE`,
      date: o.date,
      type: 'Sale',
      sourceType: 'order',
      sourceId: o.id,
      description: `Sale ${o.id}${who} (${o.status})`,
      credit: o.total,
      debit: 0,
      settledAmount: o.amountPaid,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      notes: o.notes,
    });
  } else if (o.amountPaid > 0) {
    // A cancelled order earns no revenue, but money taken must still be traceable.
    lines.push({
      id: `TXN-${o.id}-SALE`,
      date: o.date,
      type: 'Sale',
      sourceType: 'order',
      sourceId: o.id,
      description: `Payment on cancelled order ${o.id}${who}`,
      credit: o.amountPaid,
      debit: 0,
      settledAmount: o.amountPaid,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      notes: o.notes,
    });
  }
  if (o.refundAmount > 0) {
    lines.push({
      id: `TXN-${o.id}-REFUND`,
      date: o.date,
      type: 'Refund',
      sourceType: 'order',
      sourceId: o.id,
      description: `Refund on order ${o.id}${who}`,
      credit: 0,
      debit: o.refundAmount,
      settledAmount: o.refundAmount,
      paymentMethod: o.paymentMethod,
      paymentStatus: 'Refunded',
      notes: '',
    });
  }
  return lines;
}

export function ledgerForPurchase(p: Purchase): LedgerLine[] {
  if (p.status === 'Void') return [];
  return [
    {
      id: `TXN-${p.id}`,
      date: p.date,
      type: 'Food Purchase',
      sourceType: 'purchase',
      sourceId: p.id,
      description: `${p.productName} (${p.quantity} ${p.unit})${p.supplierName ? ' — ' + p.supplierName : ''}`,
      credit: 0,
      debit: p.totalAmount,
      settledAmount: p.amountPaid,
      paymentMethod: p.paymentMethod,
      paymentStatus: p.paymentStatus,
      notes: p.notes,
    },
  ];
}

export function ledgerForExpense(e: Expense): LedgerLine[] {
  if (e.status === 'Void') return [];
  return [
    {
      id: `TXN-${e.id}`,
      date: e.date,
      type: 'Operational Expense',
      sourceType: 'expense',
      sourceId: e.id,
      description: `${e.category}: ${e.title}${e.payee ? ' — ' + e.payee : ''}`,
      credit: 0,
      debit: e.amount,
      settledAmount: e.amountPaid,
      paymentMethod: e.paymentMethod,
      paymentStatus: e.paymentStatus,
      notes: e.notes,
    },
  ];
}

export function ledgerForManual(id: string, input: ManualTransactionInput): LedgerLine {
  const isIncome = input.type === 'Other Income';
  return {
    id,
    date: input.date,
    type: input.type,
    sourceType: 'manual',
    sourceId: null,
    description: input.description,
    credit: isIncome ? input.amount : 0,
    debit: isIncome ? 0 : input.amount,
    settledAmount: input.amount,
    paymentMethod: input.paymentMethod,
    paymentStatus: 'Paid',
    notes: input.notes,
  };
}

export const SOURCE_ROUTES: Record<Exclude<TransactionSource, 'manual'>, string> = {
  investment: '/investments',
  order: '/orders',
  purchase: '/purchases',
  expense: '/expenses',
};
