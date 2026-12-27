import { BACKUP_APP_ID } from '../models';
import { validateBackup } from './backup-validator';

const valid = () => ({
  app: BACKUP_APP_ID,
  schemaVersion: 1,
  exportedAt: '2026-12-22T10:00:00.000Z',
  data: {
    investments: [{ id: 'INV-1', date: '2026-01-01', amount: 100 }],
    orders: [{ id: 'ORD-1', date: '2026-01-02', subtotal: 1, discount: 0, taxAmount: 0, total: 1, amountPaid: 1, refundAmount: 0 }],
    orderItems: [{ id: 'ORD-1-L1', orderId: 'ORD-1', unitPrice: 1, total: 1 }],
    purchases: [],
    expenses: [],
    transactions: [],
    categories: [],
    suppliers: [],
    settings: [],
  },
});

describe('validateBackup', () => {
  it('accepts a valid backup and counts rows', () => {
    const r = validateBackup(valid(), 1);
    expect(r.ok).toBeTrue();
    expect(r.counts?.orders).toBe(1);
  });

  it('rejects foreign files and newer schemas', () => {
    expect(validateBackup({ foo: 1 }, 1).ok).toBeFalse();
    expect(validateBackup({ ...valid(), schemaVersion: 9 }, 1).ok).toBeFalse();
    expect(validateBackup('nope', 1).ok).toBeFalse();
  });

  it('rejects invalid dates, non-integer money and duplicate ids', () => {
    const b = valid();
    b.data.investments = [
      { id: 'INV-1', date: '2026-02-30', amount: 100 },
      { id: 'INV-1', date: '2026-01-01', amount: 1.5 },
    ];
    const r = validateBackup(b, 1);
    expect(r.ok).toBeFalse();
    expect(r.errors.join(' ')).toContain('invalid date');
    expect(r.errors.join(' ')).toContain('duplicate id');
    expect(r.errors.join(' ')).toContain('integer');
  });

  it('drops orphaned order items with a warning', () => {
    const b = valid();
    b.data.orderItems.push({ id: 'X-L1', orderId: 'MISSING', unitPrice: 1, total: 1 });
    const r = validateBackup(b, 1);
    expect(r.ok).toBeTrue();
    expect(r.warnings.length).toBe(1);
    expect(r.file!.data.orderItems.length).toBe(1);
  });
});
