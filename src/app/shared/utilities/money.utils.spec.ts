import { formatMoney, fromPaise, multiplyQuantity, percentOf, sumPaise, toPaise } from './money.utils';

describe('money utils', () => {
  it('converts rupees to integer paise without float errors', () => {
    expect(toPaise(1.005)).toBe(101);
    expect(toPaise(0.1 + 0.2)).toBe(30);
    expect(toPaise('1,234.56')).toBe(123456);
    expect(toPaise(null)).toBe(0);
    expect(toPaise('abc')).toBe(0);
    expect(fromPaise(123456)).toBe(1234.56);
  });

  it('multiplies fractional quantities and rounds half up', () => {
    expect(multiplyQuantity(2.5, 4199)).toBe(10498);
    expect(multiplyQuantity(0.333, 300)).toBe(100);
  });

  it('computes percentages to the paisa', () => {
    expect(percentOf(24000, 5)).toBe(1200);
    expect(percentOf(999, 18)).toBe(180); // 179.82 -> 180
  });

  it('sums safely', () => {
    expect(sumPaise([10, 20, NaN, 30])).toBe(60);
  });

  it('formats INR with Indian digit grouping', () => {
    expect(formatMoney(toPaise(120000))).toBe('₹1,20,000.00');
    expect(formatMoney(toPaise(12500000), { decimals: false })).toBe('₹1,25,00,000');
    expect(formatMoney(toPaise(150000), { compact: true })).toBe('₹1.5 L');
    expect(formatMoney(toPaise(25000000), { compact: true })).toBe('₹2.5 Cr');
  });
});
