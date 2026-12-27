import { DateRange } from '../../shared/utilities/date.utils';
import { Paise } from '../../shared/utilities/money.utils';
import { Expense } from './expense.model';
import { Investment } from './investment.model';
import { Order } from './order.model';
import { Purchase } from './purchase.model';
import { FinancialTransaction } from './transaction.model';

/** Everything the calculation service needs; always loaded from the database. */
export interface FinancialDataset {
  investments: Investment[];
  orders: Order[];
  purchases: Purchase[];
  expenses: Expense[];
  transactions: FinancialTransaction[];
}

export interface OrderStats {
  total: number;
  pending: number;
  inPreparation: number;
  ready: number;
  /** pending + inPreparation + ready */
  open: number;
  completed: number;
  cancelled: number;
  paid: number;
  partiallyPaid: number;
  unpaid: number;
  refunded: number;
  /** Orders whose revenue is recognized under the current rules. */
  recognized: number;
}

export interface CashFlow {
  /** Settled credits (customer payments, other income). */
  inflow: Paise;
  /** Settled debits (investments made, purchases paid, expenses paid, refunds, other payments). */
  outflow: Paise;
  net: Paise;
}

/** How much of the owner's investment has come back through the business's cash. */
export interface InvestmentRecovery {
  /** Settled cash invested (all time). */
  invested: Paise;
  /** Net operating cash: every settled cash movement except investments. Can be negative. */
  recovered: Paise;
  /** invested − recovered, never below 0. */
  remaining: Paise;
  /** recovered ÷ invested × 100; null when nothing is invested. */
  percent: number | null;
}

export interface FinancialSummary {
  range: DateRange | null;
  totalInvestment: Paise;
  /** Sum of non-cancelled order totals (billed, before recognition rules). */
  grossSales: Paise;
  /** Refunds on recognized orders that were deducted from revenue. */
  revenueRefunds: Paise;
  /** Recognized revenue = completed orders (per rule) − applicable refunds. */
  totalRevenue: Paise;
  foodExpenses: Paise;
  otherExpenses: Paise;
  operatingExpenses: Paise;
  netProfit: Paise;
  /** null when revenue is zero (margin is undefined). */
  profitMargin: number | null;
  averageOrderValue: Paise;
  orders: OrderStats;
  /** Customer payments received minus refunds paid. */
  cashCollected: Paise;
  /** Completed (recognized) orders' unpaid balances. */
  receivables: Paise;
  /** Unpaid portions of active purchases and expenses. */
  payables: Paise;
  cashFlow: CashFlow;
}

export interface TrendPoint {
  key: string;
  label: string;
  investment: Paise;
  revenue: Paise;
  foodExpenses: Paise;
  otherExpenses: Paise;
  operatingExpenses: Paise;
  profit: Paise;
  orders: number;
}

export type TrendGranularity = 'day' | 'week' | 'month';

export interface BreakdownRow {
  label: string;
  amount: Paise;
  count: number;
  /** Share of the breakdown total, 0-100. */
  share: number;
}
