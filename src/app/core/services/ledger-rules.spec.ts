import { Investment, OrderHeader, Purchase } from '../models';
import { ledgerForInvestment, ledgerForManual, ledgerForOrder, ledgerForPurchase } from './ledger-rules';

const base = { createdAt: 'x', updatedAt: 'x' };

const header = (extra: Partial<OrderHeader>): OrderHeader => ({
  id: 'ORD-1',
  date: '2026-03-10',
  customerName: 'Asha',
  customerPhone: '',
  subtotal: 10000,
  discount: 0,
  taxPercent: 0,
  taxAmount: 0,
  total: 10000,
  amountPaid: 10000,
  refundAmount: 0,
  paymentMethod: 'UPI',
  paymentStatus: 'Paid',
  status: 'Completed',
  completedAt: null,
  notes: '',
  ...base,
  ...extra,
});

describe('ledger rules', () => {
  it('investments debit the full amount (cash out, owner view) with a deterministic id', () => {
    const inv = { id: 'INV-1', date: '2026-01-01', investorName: 'A', type: 'Initial Investment', amount: 500, paymentMethod: 'Cash', description: '', notes: '', status: 'Active', ...base } as Investment;
    const lines = ledgerForInvestment(inv);
    expect(lines.length).toBe(1);
    expect(lines[0]).toEqual(jasmine.objectContaining({ id: 'TXN-INV-1', credit: 0, debit: 500, settledAmount: 500, sourceId: 'INV-1' }));
    expect(ledgerForInvestment({ ...inv, status: 'Void' })).toEqual([]);
  });

  it('orders create a sale line and a separate refund line', () => {
    const lines = ledgerForOrder(header({ refundAmount: 2500 }));
    expect(lines.map((l) => l.type)).toEqual(['Sale', 'Refund']);
    expect(lines[0].credit).toBe(10000);
    expect(lines[1].debit).toBe(2500);
  });

  it('unpaid orders settle nothing', () => {
    const [sale] = ledgerForOrder(header({ status: 'Pending', amountPaid: 0, paymentStatus: 'Unpaid' }));
    expect(sale.credit).toBe(10000);
    expect(sale.settledAmount).toBe(0);
  });

  it('cancelled orders produce no sale unless money was taken', () => {
    expect(ledgerForOrder(header({ status: 'Cancelled', amountPaid: 0, paymentStatus: 'Unpaid' }))).toEqual([]);
    const lines = ledgerForOrder(header({ status: 'Cancelled', amountPaid: 4000, refundAmount: 4000, paymentStatus: 'Refunded' }));
    expect(lines.map((l) => [l.type, l.credit, l.debit])).toEqual([
      ['Sale', 4000, 0],
      ['Refund', 0, 4000],
    ]);
  });

  it('purchases debit the total and settle the paid part', () => {
    const p = { id: 'PUR-1', date: '2026-01-01', totalAmount: 900, amountPaid: 300, paymentStatus: 'Partially Paid', status: 'Active', productName: 'Rice', quantity: 3, unit: 'KG', supplierName: 'S', paymentMethod: 'Cash', notes: '' } as Purchase;
    const [line] = ledgerForPurchase(p);
    expect(line.debit).toBe(900);
    expect(line.settledAmount).toBe(300);
  });

  it('manual entries map type to credit or debit', () => {
    expect(ledgerForManual('T1', { date: '2026-01-01', type: 'Other Income', amount: 100, description: 'x', paymentMethod: 'Cash', notes: '' }).credit).toBe(100);
    expect(ledgerForManual('T2', { date: '2026-01-01', type: 'Other Payment', amount: 100, description: 'x', paymentMethod: 'Cash', notes: '' }).debit).toBe(100);
  });
});
