import { Injectable, inject } from '@angular/core';
import { AppSettings, Order, OrderDraft, OrderStatus, OrderWrite } from '../models';
import { OrderRepository } from '../repositories/repositories';
import { FinancialCalculationService } from './financial-calculation.service';
import { FinanceStore } from './finance-store.service';

export class ValidationError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join(' '));
    this.name = 'ValidationError';
  }
}

/**
 * Order business rules: computes totals through FinancialCalculationService,
 * applies the "auto mark paid on completion" setting, and validates payment
 * consistency before anything reaches the repository.
 */
@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly repo = inject(OrderRepository);
  private readonly calc = inject(FinancialCalculationService);
  private readonly store = inject(FinanceStore);

  /** Validates a draft and turns it into a fully computed record. Throws ValidationError. */
  buildWrite(draft: OrderDraft, settings: Pick<AppSettings, 'autoMarkPaidOnCompletion'> = this.store.settings()): OrderWrite {
    const problems: string[] = [];
    const items = draft.items.filter((i) => i.name.trim() !== '');
    if (!items.length) problems.push('Add at least one order item.');
    items.forEach((item, idx) => {
      if (!(item.quantity > 0)) problems.push(`Item ${idx + 1}: quantity must be greater than zero.`);
      if (!(item.unitPrice >= 0)) problems.push(`Item ${idx + 1}: unit price cannot be negative.`);
    });
    if (draft.taxPercent < 0 || draft.taxPercent > 100) problems.push('Tax must be between 0% and 100%.');

    const totals = this.calc.calculateOrderTotals(items, 0, 0);
    if (draft.discount < 0) problems.push('Discount cannot be negative.');
    if (draft.discount > totals.subtotal) problems.push('Discount cannot exceed the order subtotal.');

    const computed = this.calc.calculateOrderTotals(items, draft.discount, draft.taxPercent);
    let amountPaid = Math.max(0, draft.amountPaid);
    let paymentStatus = draft.paymentStatus;

    if (draft.status === 'Completed' && settings.autoMarkPaidOnCompletion && (paymentStatus === 'Unpaid' || paymentStatus === 'Partially Paid')) {
      amountPaid = computed.total;
      paymentStatus = 'Paid';
    }

    const refund = Math.max(0, draft.refundAmount);
    if (amountPaid > computed.total) problems.push('Amount paid cannot exceed the order total.');
    if (refund > amountPaid) problems.push('Refund cannot exceed the amount paid.');

    switch (paymentStatus) {
      case 'Paid':
        if (amountPaid !== computed.total) problems.push('A "Paid" order must have amount paid equal to the order total.');
        break;
      case 'Partially Paid':
        if (!(amountPaid > 0 && amountPaid < computed.total)) problems.push('"Partially Paid" requires an amount paid between zero and the order total.');
        break;
      case 'Unpaid':
        if (amountPaid !== 0) problems.push('An "Unpaid" order cannot have an amount paid.');
        break;
      case 'Refunded':
        if (!(refund > 0)) problems.push('A "Refunded" order must have a refund amount.');
        break;
    }
    if (refund > 0 && paymentStatus !== 'Refunded' && draft.status !== 'Cancelled' && refund === amountPaid) {
      problems.push('The full payment was refunded: set payment status to "Refunded".');
    }

    if (problems.length) throw new ValidationError(problems);

    return {
      date: draft.date,
      customerName: draft.customerName.trim(),
      customerPhone: draft.customerPhone.trim(),
      items: items.map((item, idx) => ({ ...item, name: item.name.trim(), total: computed.lineTotals[idx] })),
      subtotal: computed.subtotal,
      discount: computed.discount,
      taxPercent: draft.taxPercent,
      taxAmount: computed.taxAmount,
      total: computed.total,
      amountPaid,
      refundAmount: refund,
      paymentMethod: draft.paymentMethod,
      paymentStatus,
      status: draft.status,
      notes: draft.notes.trim(),
    };
  }

  /** Async so validation failures always surface as a rejected promise. */
  async create(draft: OrderDraft): Promise<Order> {
    return this.repo.create(this.buildWrite(draft));
  }

  async update(id: string, draft: OrderDraft): Promise<Order> {
    return this.repo.update(id, this.buildWrite(draft));
  }

  delete(id: string): Promise<void> {
    return this.repo.delete(id);
  }

  toDraft(order: Order): OrderDraft {
    return {
      date: order.date,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      items: order.items.map((i) => ({ name: i.name, quantity: i.quantity, unitPrice: i.unitPrice })),
      discount: order.discount,
      taxPercent: order.taxPercent,
      amountPaid: order.amountPaid,
      refundAmount: order.refundAmount,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      status: order.status,
      notes: order.notes,
    };
  }

  /** Quick status change from the order details page. */
  changeStatus(order: Order, status: OrderStatus): Promise<Order> {
    return this.update(order.id, { ...this.toDraft(order), status });
  }

  /** Records full payment of the outstanding balance. */
  markPaid(order: Order): Promise<Order> {
    return this.update(order.id, { ...this.toDraft(order), amountPaid: order.total, paymentStatus: 'Paid' });
  }

  /** Refunds everything collected and marks the payment Refunded. */
  refundInFull(order: Order): Promise<Order> {
    return this.update(order.id, { ...this.toDraft(order), refundAmount: order.amountPaid, paymentStatus: 'Refunded' });
  }
}
