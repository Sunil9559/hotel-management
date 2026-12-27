import { Injectable, inject } from '@angular/core';
import { AppSettings, FinancialDataset, FinancialSummary, TrendGranularity, TrendPoint, revenueRulesFrom } from '../models';
import { DateRange, describeRange, isInRange, todayISO } from '../../shared/utilities/date.utils';
import { sumPaise } from '../../shared/utilities/money.utils';
import { FinancialCalculationService } from './financial-calculation.service';

export type ReportType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'profit-loss'
  | 'investment'
  | 'sales'
  | 'orders'
  | 'purchases'
  | 'expenses'
  | 'category-expense'
  | 'transactions';

export const REPORT_TYPES: { value: ReportType; label: string; icon: string; description: string }[] = [
  { value: 'daily', label: 'Daily Financial Report', icon: 'today', description: 'Day-by-day revenue, expenses and profit' },
  { value: 'weekly', label: 'Weekly Financial Report', icon: 'date_range', description: 'Week-by-week performance' },
  { value: 'monthly', label: 'Monthly Financial Report', icon: 'calendar_month', description: 'Month-by-month performance' },
  { value: 'yearly', label: 'Yearly Financial Report', icon: 'event', description: 'Year-by-year performance' },
  { value: 'profit-loss', label: 'Profit & Loss Report', icon: 'balance', description: 'Revenue, operating expenses and profit' },
  { value: 'investment', label: 'Investment Report', icon: 'account_balance', description: 'All capital contributions' },
  { value: 'sales', label: 'Sales Report', icon: 'point_of_sale', description: 'Recognized sales and cash collected' },
  { value: 'orders', label: 'Order Report', icon: 'receipt_long', description: 'Every order with status and payment' },
  { value: 'purchases', label: 'Food Purchase Report', icon: 'shopping_basket', description: 'Kitchen material purchases' },
  { value: 'expenses', label: 'Expense Report', icon: 'payments', description: 'Operational expenses' },
  { value: 'category-expense', label: 'Category-Wise Expense Report', icon: 'donut_large', description: 'Spending by category' },
  { value: 'transactions', label: 'Transaction Report', icon: 'swap_horiz', description: 'Complete ledger with cash flow' },
];

export type CellKind = 'text' | 'money' | 'number' | 'date' | 'percent';
/** Money cells hold integer paise. */
export type ReportCell = string | number | null;

export interface ReportColumn {
  header: string;
  kind: CellKind;
}

export interface ReportTable {
  title: string;
  columns: ReportColumn[];
  rows: ReportCell[][];
  totals?: ReportCell[];
}

export interface ReportChartSpec {
  title: string;
  kind: 'bar' | 'line' | 'stacked' | 'doughnut';
  labels: string[];
  series: { label: string; data: number[]; slot: number }[];
}

export interface SummaryRow {
  label: string;
  value: number | null;
  kind: 'money' | 'number' | 'percent';
}

export interface ReportDocument {
  type: ReportType;
  title: string;
  range: DateRange | null;
  periodLabel: string;
  generatedAt: string;
  summary: FinancialSummary;
  summaryRows: SummaryRow[];
  tables: ReportTable[];
  charts: ReportChartSpec[];
}

const money = (header: string): ReportColumn => ({ header, kind: 'money' });
const text = (header: string): ReportColumn => ({ header, kind: 'text' });
const date = (header = 'Date'): ReportColumn => ({ header, kind: 'date' });
const num = (header: string): ReportColumn => ({ header, kind: 'number' });
const pct = (header: string): ReportColumn => ({ header, kind: 'percent' });

/**
 * Builds report documents. All numbers come from FinancialCalculationService,
 * so the Reports page, PDF and Excel exports always match the dashboard.
 */
@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly calc = inject(FinancialCalculationService);

  build(type: ReportType, range: DateRange | null, data: FinancialDataset, settings: AppSettings): ReportDocument {
    const rules = revenueRulesFrom(settings);
    const summary = this.calc.summarize(data, range, rules);
    const meta = REPORT_TYPES.find((r) => r.value === type)!;
    const doc: ReportDocument = {
      type,
      title: meta.label,
      range,
      periodLabel: describeRange(range, settings.dateFormat),
      generatedAt: new Date().toISOString(),
      summary,
      summaryRows: this.summaryRows(summary),
      tables: [],
      charts: [],
    };
    const concrete = range ?? this.dataExtent(data);
    const inRange = <T extends { date: string }>(rows: T[]) => rows.filter((r) => isInRange(r.date, range));

    switch (type) {
      case 'daily':
      case 'weekly':
      case 'monthly':
      case 'yearly': {
        const granularity: TrendGranularity = type === 'daily' ? 'day' : type === 'weekly' ? 'week' : 'month';
        let points = this.calc.trend(data, concrete, granularity, rules);
        if (type === 'yearly') points = this.byYear(points);
        doc.tables.push(this.periodTable(type === 'yearly' ? 'Year-wise summary' : `${meta.label.split(' ')[0]} breakdown`, points));
        doc.tables.push(this.ledgerTable(inRange(data.transactions)));
        doc.charts.push({
          title: 'Revenue vs operating expenses',
          kind: 'bar',
          labels: points.map((p) => p.label),
          series: [
            { label: 'Revenue', data: points.map((p) => p.revenue), slot: 0 },
            { label: 'Operating expenses', data: points.map((p) => p.operatingExpenses), slot: 1 },
          ],
        });
        doc.charts.push({ title: 'Net profit', kind: 'line', labels: points.map((p) => p.label), series: [{ label: 'Net profit', data: points.map((p) => p.profit), slot: 5 }] });
        break;
      }
      case 'profit-loss': {
        doc.tables.push(this.profitLossStatement(data, range, summary));
        const points = this.calc.trend(data, concrete, 'month', rules);
        doc.tables.push(this.periodTable('Monthly profit & loss', points));
        doc.charts.push({
          title: 'Monthly profit & loss',
          kind: 'bar',
          labels: points.map((p) => p.label),
          series: [
            { label: 'Revenue', data: points.map((p) => p.revenue), slot: 0 },
            { label: 'Operating expenses', data: points.map((p) => p.operatingExpenses), slot: 1 },
          ],
        });
        break;
      }
      case 'investment': {
        const rows = inRange(data.investments);
        const breakdown = this.calc.investmentBreakdown(data.investments, range);
        doc.tables.push(this.breakdownTable('Investment by type', 'Type', breakdown));
        doc.tables.push({
          title: 'Investment history',
          columns: [text('ID'), date(), text('Investor'), text('Type'), text('Method'), text('Status'), money('Amount')],
          rows: rows.map((i) => [i.id, i.date, i.investorName, i.type, i.paymentMethod, i.status, i.amount]),
          totals: ['Total (active)', null, null, null, null, null, summary.totalInvestment],
        });
        doc.charts.push(this.doughnut('Investment by type', breakdown));
        break;
      }
      case 'sales': {
        const orders = inRange(data.orders).filter((o) => this.calc.isRevenueRecognized(o, rules));
        const items = this.calc.breakdown(
          orders.flatMap((o) => o.items),
          (i) => i.name,
          (i) => i.total,
        );
        const points = this.calc.trend(data, concrete, this.autoGranularity(concrete), rules);
        doc.tables.push({
          title: 'Recognized sales',
          columns: [text('Order ID'), date(), text('Customer'), text('Payment'), money('Billed'), money('Refund'), money('Revenue')],
          rows: orders.map((o) => [o.id, o.date, o.customerName || 'Walk-in', o.paymentStatus, o.total, o.refundAmount, this.calc.orderRevenue(o, rules)]),
          totals: ['Total', null, null, null, sumPaise(orders.map((o) => o.total)), summary.revenueRefunds, summary.totalRevenue],
        });
        doc.tables.push(this.breakdownTable('Sales by item', 'Item', items));
        doc.charts.push({ title: 'Sales trend', kind: 'bar', labels: points.map((p) => p.label), series: [{ label: 'Revenue', data: points.map((p) => p.revenue), slot: 0 }] });
        break;
      }
      case 'orders': {
        const orders = inRange(data.orders);
        const s = summary.orders;
        doc.tables.push({
          title: 'Orders by status',
          columns: [text('Status'), num('Orders')],
          rows: [
            ['Pending', s.pending],
            ['In Preparation', s.inPreparation],
            ['Ready', s.ready],
            ['Completed', s.completed],
            ['Cancelled', s.cancelled],
          ],
          totals: ['Total', s.total],
        });
        doc.tables.push({
          title: 'All orders',
          columns: [text('Order ID'), date(), text('Customer'), num('Items'), text('Status'), text('Payment'), money('Total'), money('Paid'), money('Refund')],
          rows: orders.map((o) => [o.id, o.date, o.customerName || 'Walk-in', o.items.length, o.status, o.paymentStatus, o.total, o.amountPaid, o.refundAmount]),
          totals: ['Total', null, null, null, null, null, sumPaise(orders.map((o) => o.total)), sumPaise(orders.map((o) => o.amountPaid)), sumPaise(orders.map((o) => o.refundAmount))],
        });
        doc.charts.push({
          title: 'Orders by status',
          kind: 'doughnut',
          labels: ['Completed', 'Pending', 'In Preparation', 'Ready', 'Cancelled'],
          series: [{ label: 'Orders', data: [s.completed, s.pending, s.inPreparation, s.ready, s.cancelled], slot: 0 }],
        });
        break;
      }
      case 'purchases': {
        const rows = inRange(data.purchases);
        const byCategory = this.calc.foodBreakdown(data.purchases, 'category', range);
        doc.tables.push(this.breakdownTable('By category', 'Category', byCategory));
        doc.tables.push(this.breakdownTable('By product', 'Product', this.calc.foodBreakdown(data.purchases, 'productName', range)));
        doc.tables.push(this.breakdownTable('By supplier', 'Supplier', this.calc.foodBreakdown(data.purchases, 'supplierName', range)));
        doc.tables.push({
          title: 'Purchase history',
          columns: [text('ID'), date(), text('Product'), text('Category'), text('Supplier'), text('Qty'), money('Unit price'), text('Payment'), money('Total')],
          rows: rows.map((p) => [p.id, p.date, p.productName, p.category, p.supplierName, `${p.quantity} ${p.unit}`, p.unitPrice, p.status === 'Void' ? 'Void' : p.paymentStatus, p.totalAmount]),
          totals: ['Total (active)', null, null, null, null, null, null, null, summary.foodExpenses],
        });
        doc.charts.push(this.doughnut('Food purchases by category', byCategory));
        break;
      }
      case 'expenses': {
        const rows = inRange(data.expenses);
        const byCategory = this.calc.expenseBreakdown(data.expenses, range);
        doc.tables.push(this.breakdownTable('By category', 'Category', byCategory));
        doc.tables.push({
          title: 'Expense history',
          columns: [text('ID'), date(), text('Title'), text('Category'), text('Payee'), text('Payment'), money('Amount')],
          rows: rows.map((e) => [e.id, e.date, e.title, e.category, e.payee, e.status === 'Void' ? 'Void' : e.paymentStatus, e.amount]),
          totals: ['Total (active)', null, null, null, null, null, summary.otherExpenses],
        });
        doc.charts.push(this.doughnut('Expenses by category', byCategory));
        break;
      }
      case 'category-expense': {
        const food = this.calc.foodBreakdown(data.purchases, 'category', range).map((r) => ({ ...r, label: `Food · ${r.label}` }));
        const other = this.calc.expenseBreakdown(data.expenses, range);
        const total = summary.operatingExpenses;
        const combined = [...food, ...other]
          .map((r) => ({ ...r, share: total ? Math.round((r.amount / total) * 10_000) / 100 : 0 }))
          .sort((a, b) => b.amount - a.amount);
        doc.tables.push(this.breakdownTable('All operating expenses by category', 'Category', combined));
        doc.tables.push(this.breakdownTable('Food purchases by category', 'Category', this.calc.foodBreakdown(data.purchases, 'category', range)));
        doc.tables.push(this.breakdownTable('Other expenses by category', 'Category', other));
        doc.charts.push(this.doughnut('Operating expenses by category', combined));
        break;
      }
      case 'transactions': {
        const rows = inRange(data.transactions);
        const byType = this.calc.breakdown(
          rows,
          (t) => t.type,
          (t) => t.credit || t.debit,
        );
        doc.tables.push({
          title: 'Cash flow',
          columns: [text('Measure'), money('Amount')],
          rows: [
            ['Cash in (settled credits)', summary.cashFlow.inflow],
            ['Cash out (settled debits)', summary.cashFlow.outflow],
          ],
          totals: ['Net cash flow', summary.cashFlow.net],
        });
        doc.tables.push(this.breakdownTable('By transaction type (gross)', 'Type', byType));
        doc.tables.push(this.ledgerTable(rows));
        doc.charts.push({
          title: 'Cash in vs cash out',
          kind: 'bar',
          labels: ['Cash in', 'Cash out'],
          series: [{ label: 'Amount', data: [summary.cashFlow.inflow, summary.cashFlow.outflow], slot: 0 }],
        });
        break;
      }
    }
    return doc;
  }

  /** "Report information" block shared by every report. */
  summaryRows(s: FinancialSummary): SummaryRow[] {
    return [
      { label: 'Total Investment', value: s.totalInvestment, kind: 'money' },
      { label: 'Total Revenue', value: s.totalRevenue, kind: 'money' },
      { label: 'Total Expenses', value: s.operatingExpenses, kind: 'money' },
      { label: 'Food Purchase Expenses', value: s.foodExpenses, kind: 'money' },
      { label: 'Other Expenses', value: s.otherExpenses, kind: 'money' },
      { label: s.netProfit >= 0 ? 'Total Profit' : 'Total Loss', value: s.netProfit, kind: 'money' },
      { label: 'Profit Margin', value: s.profitMargin, kind: 'percent' },
      { label: 'Total Orders', value: s.orders.total, kind: 'number' },
      { label: 'Completed Orders', value: s.orders.completed, kind: 'number' },
      { label: 'Pending Orders', value: s.orders.open, kind: 'number' },
      { label: 'Cancelled Orders', value: s.orders.cancelled, kind: 'number' },
      { label: 'Cash Collected', value: s.cashCollected, kind: 'money' },
    ];
  }

  /** Earliest record date → today, used when the report covers all time. */
  dataExtent(data: FinancialDataset): DateRange {
    const today = todayISO();
    let start = today;
    for (const list of [data.investments, data.orders, data.purchases, data.expenses, data.transactions] as { date: string }[][]) {
      for (const r of list) if (r.date < start) start = r.date;
    }
    let end = today;
    for (const list of [data.investments, data.orders, data.purchases, data.expenses] as { date: string }[][]) {
      for (const r of list) if (r.date > end) end = r.date;
    }
    return { start, end };
  }

  private autoGranularity(range: DateRange): TrendGranularity {
    const days = (new Date(range.end).getTime() - new Date(range.start).getTime()) / 86_400_000 + 1;
    return days <= 62 ? 'day' : days <= 200 ? 'week' : 'month';
  }

  private byYear(points: TrendPoint[]): TrendPoint[] {
    const map = new Map<string, TrendPoint>();
    for (const p of points) {
      const year = p.key.slice(0, 4);
      const y = map.get(year) ?? { ...p, key: year, label: year, investment: 0, revenue: 0, foodExpenses: 0, otherExpenses: 0, operatingExpenses: 0, profit: 0, orders: 0 };
      y.investment += p.investment;
      y.revenue += p.revenue;
      y.foodExpenses += p.foodExpenses;
      y.otherExpenses += p.otherExpenses;
      y.operatingExpenses += p.operatingExpenses;
      y.profit += p.profit;
      y.orders += p.orders;
      map.set(year, y);
    }
    return [...map.values()];
  }

  private periodTable(title: string, points: TrendPoint[]): ReportTable {
    const t = (k: keyof TrendPoint) => sumPaise(points.map((p) => p[k] as number));
    const revenue = t('revenue');
    const profit = t('profit');
    return {
      title,
      columns: [text('Period'), money('Investment'), money('Revenue'), money('Food'), money('Other'), money('Total expenses'), money('Profit / Loss'), pct('Margin'), num('Orders')],
      rows: points.map((p) => [
        p.label,
        p.investment,
        p.revenue,
        p.foodExpenses,
        p.otherExpenses,
        p.operatingExpenses,
        p.profit,
        this.calc.profitMargin(p.profit, p.revenue),
        p.orders,
      ]),
      totals: ['Total', t('investment'), revenue, t('foodExpenses'), t('otherExpenses'), t('operatingExpenses'), profit, this.calc.profitMargin(profit, revenue), t('orders')],
    };
  }

  private ledgerTable(rows: FinancialDataset['transactions']): ReportTable {
    return {
      title: 'Detailed transactions',
      columns: [date(), text('Type'), text('Description'), text('Reference'), text('Status'), money('Credit'), money('Debit'), money('Settled')],
      rows: rows.map((t) => [t.date, t.type, t.description, t.sourceId ?? 'Manual', t.paymentStatus, t.credit, t.debit, t.settledAmount]),
      totals: ['Total', null, null, null, null, sumPaise(rows.map((t) => t.credit)), sumPaise(rows.map((t) => t.debit)), null],
    };
  }

  private breakdownTable(title: string, label: string, rows: { label: string; amount: number; count: number; share: number }[]): ReportTable {
    return {
      title,
      columns: [text(label), num('Entries'), money('Amount'), pct('Share')],
      rows: rows.map((r) => [r.label, r.count, r.amount, r.share]),
      totals: ['Total', sumPaise(rows.map((r) => r.count)), sumPaise(rows.map((r) => r.amount)), rows.length ? 100 : null],
    };
  }

  private doughnut(title: string, rows: { label: string; amount: number }[]): ReportChartSpec {
    return { title, kind: 'doughnut', labels: rows.map((r) => r.label), series: [{ label: title, data: rows.map((r) => r.amount), slot: 0 }] };
  }

  /** Statement layout: revenue, cost lines by category, operating profit, memo items. */
  profitLossStatement(data: FinancialDataset, range: DateRange | null, s: FinancialSummary): ReportTable {
    const food = this.calc.foodBreakdown(data.purchases, 'category', range);
    const other = this.calc.expenseBreakdown(data.expenses, range);
    const rows: ReportCell[][] = [
      ['REVENUE', null],
      ['Gross sales billed (excl. cancelled)', s.grossSales],
      ['Completed-order sales', s.totalRevenue + s.revenueRefunds],
      ['Less: refunds', -s.revenueRefunds],
      ['Net revenue', s.totalRevenue],
      ['FOOD MATERIAL EXPENSES', null],
      ...food.map((f) => [`   ${f.label}`, f.amount]),
      ['Total food expenses', s.foodExpenses],
      ['OTHER OPERATING EXPENSES', null],
      ...other.map((o) => [`   ${o.label}`, o.amount]),
      ['Total other expenses', s.otherExpenses],
      ['Total operating expenses', s.operatingExpenses],
      [s.netProfit >= 0 ? 'NET OPERATING PROFIT' : 'NET OPERATING LOSS', s.netProfit],
      ['MEMO (not part of profit)', null],
      ['Capital invested in period', s.totalInvestment],
      ['Cash collected from customers', s.cashCollected],
      ['Net cash flow', s.cashFlow.net],
    ];
    return { title: 'Profit & loss statement', columns: [text('Line item'), money('Amount')], rows };
  }
}
