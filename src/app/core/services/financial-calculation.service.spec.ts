import { Expense, FinancialDataset, FinancialTransaction, Investment, Order, OrderStatus, PaymentStatus, Purchase } from '../models';
import { toPaise } from '../../shared/utilities/money.utils';
import { FinancialCalculationService } from './financial-calculation.service';
import { ledgerForExpense, ledgerForInvestment, ledgerForOrder, ledgerForPurchase } from './ledger-rules';

const ts = '2026-01-01T00:00:00.000Z';
let seq = 0;

function investment(amount: number, date = '2026-03-10', extra: Partial<Investment> = {}): Investment {
  return {
    id: `INV-${++seq}`,
    date,
    investorName: 'Owner',
    type: 'Initial Investment',
    amount: toPaise(amount),
    paymentMethod: 'Bank Transfer',
    description: '',
    notes: '',
    status: 'Active',
    createdAt: ts,
    updatedAt: ts,
    ...extra,
  };
}

function order(total: number, status: OrderStatus = 'Completed', date = '2026-03-10', extra: Partial<Order> = {}): Order {
  const t = toPaise(total);
  const paymentStatus: PaymentStatus = extra.paymentStatus ?? (status === 'Completed' ? 'Paid' : 'Unpaid');
  return {
    id: `ORD-${++seq}`,
    date,
    customerName: '',
    customerPhone: '',
    subtotal: t,
    discount: 0,
    taxPercent: 0,
    taxAmount: 0,
    total: t,
    amountPaid: paymentStatus === 'Paid' ? t : 0,
    refundAmount: 0,
    paymentMethod: 'Cash',
    paymentStatus,
    status,
    completedAt: null,
    notes: '',
    items: [],
    createdAt: ts,
    updatedAt: ts,
    ...extra,
  };
}

function purchase(amount: number, date = '2026-03-10', extra: Partial<Purchase> = {}): Purchase {
  return {
    id: `PUR-${++seq}`,
    date,
    supplierName: 'Supplier',
    productName: 'Rice',
    category: 'Rice',
    quantity: 1,
    unit: 'KG',
    unitPrice: toPaise(amount),
    totalAmount: toPaise(amount),
    amountPaid: toPaise(amount),
    paymentMethod: 'Cash',
    paymentStatus: 'Paid',
    invoiceNumber: '',
    description: '',
    notes: '',
    status: 'Active',
    createdAt: ts,
    updatedAt: ts,
    ...extra,
  };
}

function expense(amount: number, date = '2026-03-10', extra: Partial<Expense> = {}): Expense {
  return {
    id: `EXP-${++seq}`,
    date,
    category: 'Rent',
    title: 'Rent',
    amount: toPaise(amount),
    amountPaid: toPaise(amount),
    paymentMethod: 'Cash',
    paymentStatus: 'Paid',
    payee: '',
    description: '',
    notes: '',
    status: 'Active',
    createdAt: ts,
    updatedAt: ts,
    ...extra,
  };
}

function dataset(partial: Partial<FinancialDataset>): FinancialDataset {
  return { investments: [], orders: [], purchases: [], expenses: [], transactions: [], ...partial };
}

describe('FinancialCalculationService', () => {
  let calc: FinancialCalculationService;

  beforeEach(() => {
    calc = new FinancialCalculationService();
  });

  describe('specification scenario (section 23)', () => {
    // Initial ₹1,00,000 + additional ₹20,000; completed revenue ₹50,000; food ₹15,000; other ₹5,000.
    const data = dataset({
      investments: [investment(100_000), investment(20_000, '2026-03-12', { type: 'Additional Capital' })],
      orders: [order(30_000), order(20_000)],
      purchases: [purchase(10_000), purchase(5_000)],
      expenses: [expense(5_000)],
    });

    it('produces the expected figures', () => {
      const s = calc.summarize(data, null);
      expect(s.totalInvestment).toBe(toPaise(120_000));
      expect(s.totalRevenue).toBe(toPaise(50_000));
      expect(s.foodExpenses).toBe(toPaise(15_000));
      expect(s.otherExpenses).toBe(toPaise(5_000));
      expect(s.operatingExpenses).toBe(toPaise(20_000));
      expect(s.netProfit).toBe(toPaise(30_000));
      expect(s.profitMargin).toBe(60);
    });

    it('keeps investment out of profit', () => {
      const without = calc.summarize({ ...data, investments: [] }, null);
      const withInv = calc.summarize(data, null);
      expect(withInv.netProfit).toBe(without.netProfit);
      expect(withInv.totalRevenue).toBe(without.totalRevenue);
      expect(withInv.operatingExpenses).toBe(without.operatingExpenses);
    });

    it('treats investment as cash out and measures how much has been recovered', () => {
      const transactions: FinancialTransaction[] = [
        ...data.investments.flatMap(ledgerForInvestment),
        ...data.orders.flatMap(ledgerForOrder),
        ...data.purchases.flatMap(ledgerForPurchase),
        ...data.expenses.flatMap(ledgerForExpense),
      ].map((l) => ({ ...l, createdAt: ts, updatedAt: ts }));

      // Cash in 50,000 (sales) − cash out 120,000 (investment) − 20,000 (expenses).
      expect(calc.cashFlow(transactions)).toEqual({ inflow: toPaise(50_000), outflow: toPaise(140_000), net: toPaise(-90_000) });
      expect(calc.investmentRecovery(transactions)).toEqual({
        invested: toPaise(120_000),
        recovered: toPaise(30_000),
        remaining: toPaise(90_000),
        percent: 25,
      });
      // Profit is unchanged by the cash treatment.
      expect(calc.summarize({ ...data, transactions }, null).netProfit).toBe(toPaise(30_000));
    });

    it('reports no recovery percentage when nothing is invested', () => {
      expect(calc.investmentRecovery([])).toEqual({ invested: 0, recovered: 0, remaining: 0, percent: null });
    });
  });

  describe('revenue recognition', () => {
    it('counts only completed orders and never cancelled ones', () => {
      const orders = [order(100, 'Completed'), order(200, 'Pending'), order(300, 'In Preparation'), order(400, 'Ready'), order(500, 'Cancelled')];
      expect(calc.totalRevenue(orders)).toBe(toPaise(100));
    });

    it('deducts refunds on recognized orders only', () => {
      const refunded = order(1_000, 'Completed', '2026-03-10', { amountPaid: toPaise(1_000), refundAmount: toPaise(250) });
      const cancelledRefund = order(500, 'Cancelled', '2026-03-10', { amountPaid: toPaise(500), refundAmount: toPaise(500), paymentStatus: 'Refunded' });
      expect(calc.totalRevenue([refunded, cancelledRefund])).toBe(toPaise(750));
      expect(calc.totalRevenue([refunded], { recognition: 'completed', deductRefunds: false })).toBe(toPaise(1_000));
    });

    it('supports the completed-and-paid rule', () => {
      const paid = order(100, 'Completed');
      const partial = order(200, 'Completed', '2026-03-10', { paymentStatus: 'Partially Paid', amountPaid: toPaise(50) });
      const rules = { recognition: 'completed-and-paid' as const, deductRefunds: true };
      expect(calc.totalRevenue([paid, partial], rules)).toBe(toPaise(100));
      expect(calc.totalRevenue([paid, partial])).toBe(toPaise(300));
    });

    it('distinguishes cash collected from sales for partially paid orders', () => {
      const partial = order(1_000, 'Completed', '2026-03-10', { paymentStatus: 'Partially Paid', amountPaid: toPaise(400) });
      const s = calc.summarize(dataset({ orders: [partial] }), null);
      expect(s.totalRevenue).toBe(toPaise(1_000));
      expect(s.cashCollected).toBe(toPaise(400));
      expect(s.receivables).toBe(toPaise(600));
    });
  });

  describe('order totals', () => {
    it('computes item, subtotal, discount and tax', () => {
      const t = calc.calculateOrderTotals(
        [
          { name: 'Dosa', quantity: 2, unitPrice: toPaise(90) },
          { name: 'Tea', quantity: 3, unitPrice: toPaise(25) },
        ],
        toPaise(15),
        5,
      );
      expect(t.lineTotals).toEqual([toPaise(180), toPaise(75)]);
      expect(t.subtotal).toBe(toPaise(255));
      expect(t.taxableAmount).toBe(toPaise(240));
      expect(t.taxAmount).toBe(toPaise(12));
      expect(t.total).toBe(toPaise(252));
    });

    it('avoids floating-point drift', () => {
      // 0.1 + 0.2 style values: 3 × ₹0.10 + ₹0.20 must be exactly ₹0.50
      const t = calc.calculateOrderTotals(
        [
          { name: 'A', quantity: 3, unitPrice: toPaise(0.1) },
          { name: 'B', quantity: 1, unitPrice: toPaise(0.2) },
        ],
        0,
        0,
      );
      expect(t.total).toBe(50);
      expect(calc.lineTotal(2.5, toPaise(41.99))).toBe(10498); // 104.975 rounds half-up to 104.98
    });

    it('clamps discount to the subtotal', () => {
      const t = calc.calculateOrderTotals([{ name: 'A', quantity: 1, unitPrice: toPaise(100) }], toPaise(500), 5);
      expect(t.discount).toBe(toPaise(100));
      expect(t.total).toBe(0);
    });

    it('derives payment status', () => {
      expect(calc.derivePaymentStatus(1000, 0, 0)).toBe('Unpaid');
      expect(calc.derivePaymentStatus(1000, 400, 0)).toBe('Partially Paid');
      expect(calc.derivePaymentStatus(1000, 1000, 0)).toBe('Paid');
      expect(calc.derivePaymentStatus(1000, 1000, 1000)).toBe('Refunded');
    });
  });

  describe('expenses', () => {
    it('keeps food and other expenses separate and excludes void records', () => {
      const purchases = [purchase(100), purchase(50, '2026-03-10', { status: 'Void' })];
      const expenses = [expense(30), expense(70, '2026-03-10', { status: 'Void' })];
      expect(calc.totalFoodExpenses(purchases)).toBe(toPaise(100));
      expect(calc.totalOtherExpenses(expenses)).toBe(toPaise(30));
      expect(calc.totalOperatingExpenses(purchases, expenses)).toBe(toPaise(130));
    });

    it('computes payables from unpaid balances', () => {
      const p = purchase(100, '2026-03-10', { paymentStatus: 'Unpaid', amountPaid: 0 });
      const e = expense(80, '2026-03-10', { paymentStatus: 'Partially Paid', amountPaid: toPaise(30) });
      expect(calc.payables([p], [e])).toBe(toPaise(150));
    });
  });

  describe('profit margin', () => {
    it('handles division by zero', () => {
      expect(calc.profitMargin(toPaise(-500), 0)).toBeNull();
      expect(calc.profitMargin(0, 0)).toBeNull();
    });

    it('handles losses', () => {
      expect(calc.profitMargin(toPaise(-50), toPaise(200))).toBe(-25);
    });

    it('percentChange handles a zero base', () => {
      expect(calc.percentChange(100, 0)).toBeNull();
      expect(calc.percentChange(0, 0)).toBe(0);
      expect(calc.percentChange(150, 100)).toBe(50);
      expect(calc.percentChange(50, 100)).toBe(-50);
    });
  });

  describe('period filtering', () => {
    const data = dataset({
      orders: [order(100, 'Completed', '2026-01-31'), order(200, 'Completed', '2026-02-01'), order(400, 'Completed', '2026-02-28'), order(800, 'Completed', '2026-03-01')],
      purchases: [purchase(10, '2026-02-15'), purchase(20, '2026-03-01')],
    });

    it('uses inclusive date boundaries', () => {
      const feb = { start: '2026-02-01', end: '2026-02-28' };
      const s = calc.summarize(data, feb);
      expect(s.totalRevenue).toBe(toPaise(600));
      expect(s.foodExpenses).toBe(toPaise(10));
      expect(s.orders.total).toBe(2);
    });

    it('buckets monthly trends across a year boundary', () => {
      const points = calc.trend(
        dataset({ orders: [order(100, 'Completed', '2025-12-31'), order(50, 'Completed', '2026-01-01')] }),
        { start: '2025-12-01', end: '2026-01-31' },
        'month',
      );
      expect(points.map((p) => p.key)).toEqual(['2025-12', '2026-01']);
      expect(points.map((p) => p.revenue)).toEqual([toPaise(100), toPaise(50)]);
    });

    it('buckets weekly trends from Monday', () => {
      const points = calc.trend(
        dataset({ orders: [order(10, 'Completed', '2026-03-01'), order(20, 'Completed', '2026-03-02')] }), // Sun, Mon
        { start: '2026-02-23', end: '2026-03-08' },
        'week',
      );
      expect(points.map((p) => p.key)).toEqual(['2026-02-23', '2026-03-02']);
      expect(points.map((p) => p.revenue)).toEqual([toPaise(10), toPaise(20)]);
    });

    it('investment growth includes capital before the range', () => {
      const growth = calc.investmentGrowth([investment(100, '2025-06-01'), investment(50, '2026-02-10')], { start: '2026-01-01', end: '2026-02-28' }, 'month');
      expect(growth.map((g) => g.cumulative)).toEqual([toPaise(100), toPaise(150)]);
    });
  });

  describe('recalculation after editing history', () => {
    it('reflects edits and deletes of historical records', () => {
      const old = order(1_000, 'Completed', '2025-05-01');
      const before = calc.summarize(dataset({ orders: [old] }), null);
      expect(before.totalRevenue).toBe(toPaise(1_000));

      const edited = { ...old, total: toPaise(800), amountPaid: toPaise(800) };
      expect(calc.summarize(dataset({ orders: [edited] }), null).totalRevenue).toBe(toPaise(800));

      const cancelled = { ...edited, status: 'Cancelled' as const };
      expect(calc.summarize(dataset({ orders: [cancelled] }), null).totalRevenue).toBe(0);
      expect(calc.summarize(dataset({ orders: [] }), null).totalRevenue).toBe(0);
    });
  });

  describe('cash flow', () => {
    const line = (credit: number, debit: number, settled: number, date = '2026-03-10'): FinancialTransaction => ({
      id: `T-${++seq}`,
      date,
      type: credit ? 'Sale' : 'Food Purchase',
      sourceType: 'manual',
      sourceId: null,
      description: '',
      credit,
      debit,
      settledAmount: settled,
      paymentMethod: 'Cash',
      paymentStatus: 'Paid',
      notes: '',
      createdAt: ts,
      updatedAt: ts,
    });

    it('uses settled amounts only and adds the opening balance', () => {
      const txns = [line(1000, 0, 600), line(0, 500, 0), line(0, 300, 300)];
      expect(calc.cashFlow(txns)).toEqual({ inflow: 600, outflow: 300, net: 300 });
      expect(calc.netCashPosition(txns, 10_000)).toBe(10_300);
      expect(calc.netCashPosition([...txns, line(0, 100, 100, '2026-04-01')], 0, '2026-03-31')).toBe(300);
    });
  });

  describe('breakdown', () => {
    it('groups, sums and computes shares', () => {
      const rows = calc.foodBreakdown([purchase(75, '2026-03-10', { category: 'Rice' }), purchase(25, '2026-03-10', { category: 'Oil' })], 'category');
      expect(rows.map((r) => [r.label, r.amount, r.share])).toEqual([
        ['Rice', toPaise(75), 75],
        ['Oil', toPaise(25), 25],
      ]);
    });
  });
});
