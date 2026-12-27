import { Injectable, inject } from '@angular/core';
import {
  DatabaseSnapshot,
  Expense,
  Investment,
  OrderHeader,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Purchase,
  PurchaseUnit,
  Supplier,
} from '../models';
import { DataManagementRepository, SupplierRepository } from '../repositories/repositories';
import { ISODate, addDays, startOfMonth, todayISO } from '../../shared/utilities/date.utils';
import { toPaise } from '../../shared/utilities/money.utils';
import { FinancialCalculationService } from './financial-calculation.service';

const MENU: [string, number][] = [
  ['Masala Dosa', 90],
  ['Idli Sambar', 60],
  ['Veg Thali', 160],
  ['Paneer Butter Masala', 240],
  ['Dal Tadka', 150],
  ['Jeera Rice', 130],
  ['Butter Naan', 45],
  ['Chicken Biryani', 280],
  ['Masala Chai', 25],
  ['Filter Coffee', 35],
  ['Gulab Jamun', 60],
  ['Sweet Lassi', 70],
];

const CATALOGUE: { product: string; category: string; unit: PurchaseUnit; qty: [number, number]; price: [number, number]; supplier: string }[] = [
  { product: 'Wheat Aata', category: 'Aata (Flour)', unit: 'KG', qty: [10, 30], price: [38, 44], supplier: 'Sharma Grain Store' },
  { product: 'Toor Dal', category: 'Dal (Lentils)', unit: 'KG', qty: [5, 15], price: [140, 165], supplier: 'Sharma Grain Store' },
  { product: 'Basmati Rice', category: 'Rice', unit: 'KG', qty: [10, 25], price: [95, 120], supplier: 'Sharma Grain Store' },
  { product: 'Onion', category: 'Vegetables', unit: 'KG', qty: [10, 25], price: [28, 45], supplier: 'Fresh Mandi Traders' },
  { product: 'Tomato', category: 'Vegetables', unit: 'KG', qty: [8, 20], price: [25, 50], supplier: 'Fresh Mandi Traders' },
  { product: 'Potato', category: 'Vegetables', unit: 'KG', qty: [10, 25], price: [22, 32], supplier: 'Fresh Mandi Traders' },
  { product: 'Full Cream Milk', category: 'Milk', unit: 'L', qty: [10, 30], price: [62, 68], supplier: 'Gokul Dairy' },
  { product: 'Paneer', category: 'Dairy Products', unit: 'KG', qty: [2, 6], price: [360, 420], supplier: 'Gokul Dairy' },
  { product: 'Sunflower Oil', category: 'Oil', unit: 'L', qty: [5, 15], price: [135, 150], supplier: 'Sharma Grain Store' },
  { product: 'Desi Ghee', category: 'Ghee', unit: 'KG', qty: [1, 4], price: [580, 650], supplier: 'Gokul Dairy' },
  { product: 'Garam Masala', category: 'Spices', unit: 'Packet', qty: [2, 6], price: [85, 110], supplier: 'Spice Corner' },
  { product: 'Sugar', category: 'Sugar', unit: 'KG', qty: [5, 15], price: [42, 48], supplier: 'Sharma Grain Store' },
  { product: 'Chicken', category: 'Meat', unit: 'KG', qty: [4, 10], price: [220, 260], supplier: 'City Meat Shop' },
  { product: 'Bananas', category: 'Fruits', unit: 'PCS', qty: [24, 60], price: [5, 7], supplier: 'Fresh Mandi Traders' },
];

/** Small seeded PRNG so demo data is reproducible. */
function prng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates ~4 months of realistic sample records. Every id contains "-DEMO-"
 * so Settings → Backup can remove the demo data without touching real records.
 */
@Injectable({ providedIn: 'root' })
export class DemoDataService {
  private readonly repo = inject(DataManagementRepository);
  private readonly suppliers = inject(SupplierRepository);
  private readonly calc = inject(FinancialCalculationService);

  async load(days = 120): Promise<void> {
    const snapshot = this.generate(days);
    // Supplier names are unique: skip demo suppliers whose names already exist (unless it's the demo record itself).
    const existing = await this.suppliers.getAll();
    snapshot.suppliers = snapshot.suppliers.filter((s) => !existing.some((e) => e.name.toLowerCase() === s.name.toLowerCase() && e.id !== s.id));
    await this.repo.restoreSnapshot(snapshot, 'merge');
  }

  generate(days = 120, today: ISODate = todayISO()): DatabaseSnapshot {
    const rnd = prng(20261222);
    const pick = <T>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
    const between = (min: number, max: number) => min + rnd() * (max - min);
    const int = (min: number, max: number) => Math.floor(between(min, max + 1));
    const ts = (d: ISODate) => `${d}T10:00:00.000Z`;
    const start = addDays(today, -days);
    const seq = { inv: 0, ord: 0, pur: 0, exp: 0 };
    const id = (prefix: string, n: number) => `${prefix}-DEMO-${String(n).padStart(4, '0')}`;

    // Investments
    const investments: Investment[] = [
      ['Initial Investment', 1_000_000, 0, 'Bank Transfer'],
      ['Equipment Investment', 150_000, 10, 'Bank Transfer'],
      ['Furniture Investment', 85_000, 14, 'UPI'],
      ['Additional Capital', 200_000, 60, 'Bank Transfer'],
      ['Renovation', 60_000, 95, 'Cheque'],
    ].map(([type, amount, offset, method]) => {
      const date = addDays(start, offset as number);
      return {
        id: id('INV', ++seq.inv),
        date,
        investorName: offset === 60 ? 'Priya Mehta' : 'Rakesh Mehta',
        type: type as Investment['type'],
        amount: toPaise(amount as number),
        paymentMethod: method as PaymentMethod,
        description: `${type} (demo)`,
        notes: '',
        status: 'Active',
        createdAt: ts(date),
        updatedAt: ts(date),
      };
    });

    // Orders
    const orders: OrderHeader[] = [];
    const orderItems: OrderItem[] = [];
    const customers = ['', '', '', 'Anil Kumar', 'Sunita Rao', 'Vikram Singh', 'Meera Iyer', 'Rahul Verma', 'Fatima Khan'];
    for (let d = 15; d <= days; d++) {
      const date = addDays(start, d);
      const daysAgo = days - d;
      const count = int(14, 24) + (new Date(date).getDay() % 6 === 0 ? 6 : 0); // busier on weekends
      for (let k = 0; k < count; k++) {
        const orderId = id('ORD', ++seq.ord);
        const lines = Array.from({ length: int(1, 4) }, () => {
          const [name, price] = pick(MENU);
          return { name, quantity: int(1, 3), unitPrice: toPaise(price) };
        });
        const totals = this.calc.calculateOrderTotals(lines, rnd() < 0.1 ? toPaise(20) : 0, 5);
        let status: OrderStatus = 'Completed';
        const r = rnd();
        if (daysAgo === 0) status = r < 0.3 ? 'Pending' : r < 0.5 ? 'In Preparation' : r < 0.65 ? 'Ready' : 'Completed';
        else if (r < 0.05) status = 'Cancelled';
        let paymentStatus: PaymentStatus = 'Paid';
        let amountPaid = totals.total;
        let refundAmount = 0;
        const p = rnd();
        if (status === 'Cancelled') {
          paymentStatus = 'Unpaid';
          amountPaid = 0;
        } else if (status !== 'Completed') {
          paymentStatus = 'Unpaid';
          amountPaid = 0;
        } else if (p < 0.04) {
          paymentStatus = 'Partially Paid';
          amountPaid = Math.round(totals.total / 2);
        } else if (p < 0.06) {
          paymentStatus = 'Unpaid';
          amountPaid = 0;
        } else if (p < 0.075) {
          paymentStatus = 'Refunded';
          refundAmount = totals.total;
        }
        orders.push({
          id: orderId,
          date,
          customerName: pick(customers),
          customerPhone: '',
          subtotal: totals.subtotal,
          discount: totals.discount,
          taxPercent: 5,
          taxAmount: totals.taxAmount,
          total: totals.total,
          amountPaid,
          refundAmount,
          paymentMethod: pick<PaymentMethod>(['Cash', 'Cash', 'UPI', 'UPI', 'UPI', 'Card']),
          paymentStatus,
          status,
          completedAt: status === 'Completed' ? ts(date) : null,
          notes: '',
          createdAt: ts(date),
          updatedAt: ts(date),
        });
        lines.forEach((l, i) =>
          orderItems.push({
            id: `${orderId}-L${i + 1}`,
            orderId,
            lineNo: i + 1,
            ...l,
            total: totals.lineTotals[i],
            createdAt: ts(date),
            updatedAt: ts(date),
          }),
        );
      }
    }

    // Food purchases every day
    const purchases: Purchase[] = [];
    for (let d = 14; d <= days; d += 1) {
      const date = addDays(start, d);
      for (let k = 0; k < int(2, 4); k++) {
        const item = pick(CATALOGUE);
        const quantity = Math.round(between(item.qty[0], item.qty[1]));
        const unitPrice = toPaise(Math.round(between(item.price[0], item.price[1])));
        const totalAmount = this.calc.lineTotal(quantity, unitPrice);
        const unpaid = days - d < 6 && rnd() < 0.3;
        purchases.push({
          id: id('PUR', ++seq.pur),
          date,
          supplierName: item.supplier,
          productName: item.product,
          category: item.category,
          quantity,
          unit: item.unit,
          unitPrice,
          totalAmount,
          amountPaid: unpaid ? 0 : totalAmount,
          paymentMethod: pick<PaymentMethod>(['Cash', 'UPI', 'Bank Transfer']),
          paymentStatus: unpaid ? 'Unpaid' : 'Paid',
          invoiceNumber: `INV-${int(1000, 9999)}`,
          description: '',
          notes: '',
          status: 'Active',
          createdAt: ts(date),
          updatedAt: ts(date),
        });
      }
    }

    // Operating expenses
    const expenses: Expense[] = [];
    const addExpense = (date: ISODate, category: string, title: string, amount: number, payee: string, method: PaymentMethod = 'Bank Transfer') => {
      if (date < start || date > today) return;
      const paise = toPaise(amount);
      expenses.push({
        id: id('EXP', ++seq.exp),
        date,
        category,
        title,
        amount: paise,
        amountPaid: paise,
        paymentMethod: method,
        paymentStatus: 'Paid',
        payee,
        description: '',
        notes: '',
        status: 'Active',
        createdAt: ts(date),
        updatedAt: ts(date),
      });
    };
    let month = startOfMonth(addDays(start, 15));
    while (month <= today) {
      addExpense(addDays(month, 0), 'Rent', 'Monthly shop rent', 35_000, 'Gupta Properties');
      addExpense(addDays(month, 4), 'Employee Salaries', 'Staff salaries', 68_000, 'Staff payroll');
      addExpense(addDays(month, 9), 'Electricity Bill', 'Electricity bill', Math.round(between(7_000, 11_000)), 'State Electricity Board', 'UPI');
      addExpense(addDays(month, 10), 'Water Bill', 'Water charges', 1_200, 'Municipal Corporation', 'UPI');
      addExpense(addDays(month, 12), 'Internet', 'Broadband plan', 999, 'FiberNet', 'UPI');
      for (let w = 0; w < 4; w++) addExpense(addDays(month, 3 + w * 7), 'Gas', 'Commercial LPG cylinder', 1_850, 'Indane Gas Agency', 'Cash');
      addExpense(addDays(month, 15), 'Cleaning', 'Cleaning supplies', Math.round(between(800, 1_600)), 'CleanCo', 'Cash');
      addExpense(addDays(month, 18), 'Packaging', 'Takeaway containers', Math.round(between(1_500, 3_000)), 'PackWell', 'UPI');
      if (rnd() < 0.6) addExpense(addDays(month, 21), 'Maintenance', 'Kitchen equipment servicing', Math.round(between(1_000, 4_000)), 'CoolTech Services', 'Cash');
      if (rnd() < 0.5) addExpense(addDays(month, 24), 'Marketing', 'Social media promotion', Math.round(between(2_000, 5_000)), 'AdBoost', 'Card');
      month = startOfMonth(addDays(month, 32));
    }

    const supplierNames = [...new Set(CATALOGUE.map((c) => c.supplier))];
    const now = new Date().toISOString();
    const suppliers: Supplier[] = supplierNames.map((name, i) => ({ id: `SUP-DEMO-${i + 1}`, name, phone: '', notes: 'Demo supplier', createdAt: now, updatedAt: now }));

    return { investments, orders, orderItems, purchases, expenses, transactions: [], categories: [], suppliers, settings: [] };
  }
}
