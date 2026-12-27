import { Injectable } from '@angular/core';
import {
  BreakdownRow,
  CashFlow,
  InvestmentRecovery,
  Expense,
  FinancialDataset,
  FinancialSummary,
  FinancialTransaction,
  Investment,
  OrderHeader,
  OrderItemDraft,
  OrderStats,
  PaymentStatus,
  Purchase,
  RecordStatus,
  RevenueRules,
  TrendGranularity,
  TrendPoint,
} from '../models';
import {
  DateRange,
  ISODate,
  addDays,
  eachDay,
  eachMonth,
  eachWeek,
  formatDate,
  isInRange,
  monthLabel,
  startOfWeek,
} from '../../shared/utilities/date.utils';
import { Paise, multiplyQuantity, percentOf, sumPaise } from '../../shared/utilities/money.utils';

export interface OrderTotals {
  lineTotals: Paise[];
  subtotal: Paise;
  discount: Paise;
  taxableAmount: Paise;
  taxAmount: Paise;
  total: Paise;
}

export const DEFAULT_REVENUE_RULES: RevenueRules = { recognition: 'completed', deductRefunds: true };

/**
 * The ONLY place where financial formulas live. Every page, chart, report and
 * export calls this service, so all figures agree everywhere.
 *
 * The service is pure: no database access and no state. It receives records
 * (already loaded from the repositories) and returns numbers in integer paise.
 *
 * Definitions:
 *  - Total Investment     = Σ active investments. Capital — never revenue, never an expense.
 *  - Total Revenue        = Σ recognized orders' totals − refunds on those orders (if configured).
 *  - Food Expenses        = Σ active food-material purchases.
 *  - Other Expenses       = Σ active operational expenses.
 *  - Operating Expenses   = Food Expenses + Other Expenses.
 *  - Net Operating Profit = Total Revenue − Operating Expenses.
 *  - Profit Margin        = Net Operating Profit / Total Revenue × 100 (undefined when revenue is 0).
 *  - Cash Flow            = settled cash in − settled cash out (from the ledger).
 *                           Investment is cash OUT (owner's point of view).
 *  - Net Cash Position    = opening balance + cumulative cash flow.
 *  - Investment Recovered = cumulative cash flow excluding investments;
 *                           Remaining = Investment − Recovered.
 */
@Injectable({ providedIn: 'root' })
export class FinancialCalculationService {
  // ─────────────────────────── Order arithmetic ───────────────────────────

  /** Item Total = Quantity × Unit Price (rounded to the paisa). */
  lineTotal(quantity: number, unitPrice: Paise): Paise {
    return multiplyQuantity(quantity, unitPrice);
  }

  /**
   * Subtotal = Σ item totals; Final = Subtotal − Discount + Tax.
   * Tax is charged on the discounted amount. Discount is clamped to [0, subtotal]
   * (the order form validates this too).
   */
  calculateOrderTotals(items: OrderItemDraft[], discount: Paise, taxPercent: number): OrderTotals {
    const lineTotals = items.map((i) => this.lineTotal(i.quantity, i.unitPrice));
    const subtotal = sumPaise(lineTotals);
    const safeDiscount = Math.min(Math.max(0, Math.round(discount || 0)), subtotal);
    const taxableAmount = subtotal - safeDiscount;
    const taxAmount = percentOf(taxableAmount, Math.max(0, taxPercent || 0));
    return {
      lineTotals,
      subtotal,
      discount: safeDiscount,
      taxableAmount,
      taxAmount,
      total: taxableAmount + taxAmount,
    };
  }

  /** Suggests the payment status implied by the amounts. */
  derivePaymentStatus(total: Paise, amountPaid: Paise, refundAmount: Paise): PaymentStatus {
    if (refundAmount > 0 && refundAmount >= amountPaid && amountPaid > 0) return 'Refunded';
    if (amountPaid <= 0) return 'Unpaid';
    if (amountPaid >= total) return 'Paid';
    return 'Partially Paid';
  }

  // ─────────────────────────── Recognition rules ──────────────────────────

  isActive(record: { status: RecordStatus }): boolean {
    return record.status !== 'Void';
  }

  /** Only Completed orders are revenue; cancelled orders never are. */
  isRevenueRecognized(order: OrderHeader, rules: RevenueRules = DEFAULT_REVENUE_RULES): boolean {
    if (order.status !== 'Completed') return false;
    if (rules.recognition === 'completed-and-paid') return order.paymentStatus === 'Paid';
    return true;
  }

  /** Refund deducted from revenue for this order (0 when the order is not recognized). */
  refundDeducted(order: OrderHeader, rules: RevenueRules = DEFAULT_REVENUE_RULES): Paise {
    if (!rules.deductRefunds || !this.isRevenueRecognized(order, rules)) return 0;
    return Math.min(Math.max(0, order.refundAmount), order.total);
  }

  orderRevenue(order: OrderHeader, rules: RevenueRules = DEFAULT_REVENUE_RULES): Paise {
    if (!this.isRevenueRecognized(order, rules)) return 0;
    return order.total - this.refundDeducted(order, rules);
  }

  // ─────────────────────────── Totals ───────────────────────────

  totalInvestment(investments: Investment[], range?: DateRange | null): Paise {
    return sumPaise(investments.filter((i) => this.isActive(i) && isInRange(i.date, range)).map((i) => i.amount));
  }

  totalRevenue(orders: OrderHeader[], rules: RevenueRules = DEFAULT_REVENUE_RULES, range?: DateRange | null): Paise {
    return sumPaise(orders.filter((o) => isInRange(o.date, range)).map((o) => this.orderRevenue(o, rules)));
  }

  /** Billed value of all non-cancelled orders, whatever their stage. */
  grossSales(orders: OrderHeader[], range?: DateRange | null): Paise {
    return sumPaise(orders.filter((o) => o.status !== 'Cancelled' && isInRange(o.date, range)).map((o) => o.total));
  }

  totalFoodExpenses(purchases: Purchase[], range?: DateRange | null): Paise {
    return sumPaise(purchases.filter((p) => this.isActive(p) && isInRange(p.date, range)).map((p) => p.totalAmount));
  }

  totalOtherExpenses(expenses: Expense[], range?: DateRange | null): Paise {
    return sumPaise(expenses.filter((e) => this.isActive(e) && isInRange(e.date, range)).map((e) => e.amount));
  }

  totalOperatingExpenses(purchases: Purchase[], expenses: Expense[], range?: DateRange | null): Paise {
    return this.totalFoodExpenses(purchases, range) + this.totalOtherExpenses(expenses, range);
  }

  netProfit(revenue: Paise, operatingExpenses: Paise): Paise {
    return revenue - operatingExpenses;
  }

  /** Percentage rounded to 2 decimals; null when revenue is zero (division by zero). */
  profitMargin(netProfit: Paise, revenue: Paise): number | null {
    if (!revenue) return null;
    return Math.round((netProfit / revenue) * 10_000) / 100;
  }

  /** Percent change from previous to current; null when previous is 0 and current isn't. */
  percentChange(current: number, previous: number): number | null {
    if (previous === 0) return current === 0 ? 0 : null;
    return Math.round(((current - previous) / Math.abs(previous)) * 10_000) / 100;
  }

  orderStats(orders: OrderHeader[], rules: RevenueRules = DEFAULT_REVENUE_RULES, range?: DateRange | null): OrderStats {
    const stats: OrderStats = {
      total: 0,
      pending: 0,
      inPreparation: 0,
      ready: 0,
      open: 0,
      completed: 0,
      cancelled: 0,
      paid: 0,
      partiallyPaid: 0,
      unpaid: 0,
      refunded: 0,
      recognized: 0,
    };
    for (const o of orders) {
      if (!isInRange(o.date, range)) continue;
      stats.total++;
      switch (o.status) {
        case 'Pending':
          stats.pending++;
          break;
        case 'In Preparation':
          stats.inPreparation++;
          break;
        case 'Ready':
          stats.ready++;
          break;
        case 'Completed':
          stats.completed++;
          break;
        case 'Cancelled':
          stats.cancelled++;
          break;
      }
      switch (o.paymentStatus) {
        case 'Paid':
          stats.paid++;
          break;
        case 'Partially Paid':
          stats.partiallyPaid++;
          break;
        case 'Unpaid':
          stats.unpaid++;
          break;
        case 'Refunded':
          stats.refunded++;
          break;
      }
      if (this.isRevenueRecognized(o, rules)) stats.recognized++;
    }
    stats.open = stats.pending + stats.inPreparation + stats.ready;
    return stats;
  }

  /** Customer payments received minus refunds paid out (actual cash, not sales). */
  cashCollected(orders: OrderHeader[], range?: DateRange | null): Paise {
    return sumPaise(orders.filter((o) => isInRange(o.date, range)).map((o) => o.amountPaid - o.refundAmount));
  }

  /** Amounts still owed by customers on completed orders. */
  receivables(orders: OrderHeader[], range?: DateRange | null): Paise {
    return sumPaise(
      orders
        .filter((o) => o.status === 'Completed' && o.paymentStatus !== 'Refunded' && isInRange(o.date, range))
        .map((o) => Math.max(0, o.total - o.amountPaid)),
    );
  }

  /** Amounts the hotel still owes for purchases and expenses. */
  payables(purchases: Purchase[], expenses: Expense[], range?: DateRange | null): Paise {
    const p = purchases
      .filter((x) => this.isActive(x) && isInRange(x.date, range))
      .map((x) => Math.max(0, x.totalAmount - x.amountPaid));
    const e = expenses
      .filter((x) => this.isActive(x) && isInRange(x.date, range))
      .map((x) => Math.max(0, x.amount - x.amountPaid));
    return sumPaise(p) + sumPaise(e);
  }

  /** Settled cash movements from the ledger. */
  cashFlow(transactions: FinancialTransaction[], range?: DateRange | null): CashFlow {
    let inflow = 0;
    let outflow = 0;
    for (const t of transactions) {
      if (!isInRange(t.date, range)) continue;
      if (t.credit > 0) inflow += t.settledAmount;
      if (t.debit > 0) outflow += t.settledAmount;
    }
    return { inflow, outflow, net: inflow - outflow };
  }

  /** Opening balance + all settled cash movements up to and including `asOf`. */
  netCashPosition(transactions: FinancialTransaction[], openingBalance: Paise, asOf?: ISODate): Paise {
    const range = asOf ? { start: '0000-01-01', end: asOf } : null;
    return openingBalance + this.cashFlow(transactions, range).net;
  }

  /**
   * Investment recovery (owner's view): investments are cash out; everything
   * else the business settles in cash (sales collected − refunds − purchases and
   * expenses paid ± other income/payments) is what has come back.
   */
  investmentRecovery(transactions: FinancialTransaction[], asOf?: ISODate): InvestmentRecovery {
    const range = asOf ? { start: '0000-01-01', end: asOf } : null;
    const investmentLines = transactions.filter((t) => t.sourceType === 'investment');
    const operatingLines = transactions.filter((t) => t.sourceType !== 'investment');
    const invested = this.cashFlow(investmentLines, range).outflow;
    const recovered = this.cashFlow(operatingLines, range).net;
    return {
      invested,
      recovered,
      remaining: Math.max(0, invested - recovered),
      percent: invested > 0 ? Math.round((recovered / invested) * 10_000) / 100 : null,
    };
  }

  // ─────────────────────────── Summary ───────────────────────────

  summarize(data: FinancialDataset, range: DateRange | null, rules: RevenueRules = DEFAULT_REVENUE_RULES): FinancialSummary {
    const totalInvestment = this.totalInvestment(data.investments, range);
    const ordersInRange = data.orders.filter((o) => isInRange(o.date, range));
    const totalRevenue = this.totalRevenue(ordersInRange, rules);
    const revenueRefunds = sumPaise(ordersInRange.map((o) => this.refundDeducted(o, rules)));
    const foodExpenses = this.totalFoodExpenses(data.purchases, range);
    const otherExpenses = this.totalOtherExpenses(data.expenses, range);
    const operatingExpenses = foodExpenses + otherExpenses;
    const netProfit = this.netProfit(totalRevenue, operatingExpenses);
    const orders = this.orderStats(ordersInRange, rules);
    const recognizedTotal = sumPaise(ordersInRange.filter((o) => this.isRevenueRecognized(o, rules)).map((o) => o.total));
    return {
      range,
      totalInvestment,
      grossSales: this.grossSales(ordersInRange),
      revenueRefunds,
      totalRevenue,
      foodExpenses,
      otherExpenses,
      operatingExpenses,
      netProfit,
      profitMargin: this.profitMargin(netProfit, totalRevenue),
      averageOrderValue: orders.recognized ? Math.round(recognizedTotal / orders.recognized) : 0,
      orders,
      cashCollected: this.cashCollected(ordersInRange),
      receivables: this.receivables(ordersInRange),
      payables: this.payables(data.purchases, data.expenses, range),
      cashFlow: this.cashFlow(data.transactions, range),
    };
  }

  // ─────────────────────────── Trends & breakdowns ───────────────────────────

  bucketKey(date: ISODate, granularity: TrendGranularity): string {
    switch (granularity) {
      case 'day':
        return date;
      case 'week':
        return startOfWeek(date);
      case 'month':
        return date.slice(0, 7);
    }
  }

  bucketLabel(key: string, granularity: TrendGranularity): string {
    switch (granularity) {
      case 'day':
        return formatDate(key, 'd MMM yyyy').replace(/ \d{4}$/, '');
      case 'week':
        return `Wk ${formatDate(key, 'd MMM yyyy').replace(/ \d{4}$/, '')}`;
      case 'month':
        return monthLabel(key);
    }
  }

  /** Revenue / expenses / profit per day, week or month across the range. */
  trend(data: FinancialDataset, range: DateRange, granularity: TrendGranularity, rules: RevenueRules = DEFAULT_REVENUE_RULES): TrendPoint[] {
    const keys = granularity === 'day' ? eachDay(range) : granularity === 'week' ? eachWeek(range) : eachMonth(range);
    const map = new Map<string, TrendPoint>();
    for (const key of keys) {
      map.set(key, {
        key,
        label: this.bucketLabel(key, granularity),
        investment: 0,
        revenue: 0,
        foodExpenses: 0,
        otherExpenses: 0,
        operatingExpenses: 0,
        profit: 0,
        orders: 0,
      });
    }
    const bucket = (date: ISODate) => (isInRange(date, range) ? map.get(this.bucketKey(date, granularity)) : undefined);

    for (const i of data.investments) {
      const b = this.isActive(i) ? bucket(i.date) : undefined;
      if (b) b.investment += i.amount;
    }
    for (const o of data.orders) {
      const b = bucket(o.date);
      if (!b) continue;
      if (o.status !== 'Cancelled') b.orders++;
      b.revenue += this.orderRevenue(o, rules);
    }
    for (const p of data.purchases) {
      const b = this.isActive(p) ? bucket(p.date) : undefined;
      if (b) b.foodExpenses += p.totalAmount;
    }
    for (const e of data.expenses) {
      const b = this.isActive(e) ? bucket(e.date) : undefined;
      if (b) b.otherExpenses += e.amount;
    }
    for (const b of map.values()) {
      b.operatingExpenses = b.foodExpenses + b.otherExpenses;
      b.profit = b.revenue - b.operatingExpenses;
    }
    return [...map.values()];
  }

  /** Running total of capital invested, including everything before the range. */
  investmentGrowth(investments: Investment[], range: DateRange, granularity: TrendGranularity): { label: string; cumulative: Paise; added: Paise }[] {
    let running = this.totalInvestment(investments, { start: '0000-01-01', end: addDays(range.start, -1) });
    const points = this.trend({ investments, orders: [], purchases: [], expenses: [], transactions: [] }, range, granularity);
    return points.map((p) => {
      running += p.investment;
      return { label: p.label, cumulative: running, added: p.investment };
    });
  }

  /** Groups records by a label and sums an amount; sorted by amount descending. */
  breakdown<T>(records: T[], label: (r: T) => string, amount: (r: T) => Paise): BreakdownRow[] {
    const map = new Map<string, { amount: Paise; count: number }>();
    for (const r of records) {
      const key = label(r) || 'Uncategorized';
      const row = map.get(key) ?? { amount: 0, count: 0 };
      row.amount += amount(r);
      row.count++;
      map.set(key, row);
    }
    const total = sumPaise([...map.values()].map((r) => r.amount));
    return [...map.entries()]
      .map(([l, r]) => ({ label: l, amount: r.amount, count: r.count, share: total ? Math.round((r.amount / total) * 10_000) / 100 : 0 }))
      .sort((a, b) => b.amount - a.amount);
  }

  foodBreakdown(purchases: Purchase[], by: 'category' | 'productName' | 'supplierName', range?: DateRange | null): BreakdownRow[] {
    return this.breakdown(
      purchases.filter((p) => this.isActive(p) && isInRange(p.date, range)),
      (p) => p[by],
      (p) => p.totalAmount,
    );
  }

  expenseBreakdown(expenses: Expense[], range?: DateRange | null): BreakdownRow[] {
    return this.breakdown(
      expenses.filter((e) => this.isActive(e) && isInRange(e.date, range)),
      (e) => e.category,
      (e) => e.amount,
    );
  }

  investmentBreakdown(investments: Investment[], range?: DateRange | null): BreakdownRow[] {
    return this.breakdown(
      investments.filter((i) => this.isActive(i) && isInRange(i.date, range)),
      (i) => i.type,
      (i) => i.amount,
    );
  }
}
