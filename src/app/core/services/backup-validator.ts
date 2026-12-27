import { BACKUP_APP_ID, BackupFile, DatabaseSnapshot, SNAPSHOT_TABLES } from '../models';
import { isValidISODate } from '../../shared/utilities/date.utils';

export interface BackupValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  file?: BackupFile;
  counts?: Record<keyof DatabaseSnapshot, number>;
}

const DATED_TABLES: (keyof DatabaseSnapshot)[] = ['investments', 'orders', 'purchases', 'expenses', 'transactions'];
const MONEY_FIELDS: Partial<Record<keyof DatabaseSnapshot, string[]>> = {
  investments: ['amount'],
  orders: ['subtotal', 'discount', 'taxAmount', 'total', 'amountPaid', 'refundAmount'],
  orderItems: ['unitPrice', 'total'],
  purchases: ['unitPrice', 'totalAmount', 'amountPaid'],
  expenses: ['amount', 'amountPaid'],
  transactions: ['credit', 'debit', 'settledAmount'],
};

/**
 * Validates an untrusted backup file before anything is written.
 * Checks the envelope, schema version, every table, ids, dates and that all
 * money values are integer paise. Never throws.
 */
export function validateBackup(raw: unknown, currentSchemaVersion: number): BackupValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (msg: string): BackupValidation => ({ ok: false, errors: [...errors, msg], warnings });

  if (!raw || typeof raw !== 'object') return fail('The file is not a valid JSON backup.');
  const file = raw as Partial<BackupFile>;
  if (file.app !== BACKUP_APP_ID) return fail('This file was not created by the Hotel Finance Portal.');
  if (typeof file.schemaVersion !== 'number') return fail('The backup has no schema version.');
  if (file.schemaVersion > currentSchemaVersion) {
    return fail(`The backup is from a newer version of the app (schema ${file.schemaVersion}). Update the app first.`);
  }
  if (!file.data || typeof file.data !== 'object') return fail('The backup contains no data section.');

  const counts = {} as Record<keyof DatabaseSnapshot, number>;
  for (const table of SNAPSHOT_TABLES) {
    const rows = (file.data as unknown as Record<string, unknown>)[table];
    if (rows === undefined) {
      warnings.push(`Table "${table}" is missing; it will be treated as empty.`);
      (file.data as unknown as Record<string, unknown>)[table] = [];
      counts[table] = 0;
      continue;
    }
    if (!Array.isArray(rows)) {
      errors.push(`Table "${table}" is not a list.`);
      continue;
    }
    counts[table] = rows.length;
    const ids = new Set<string>();
    rows.forEach((row: unknown, index: number) => {
      const r = row as Record<string, unknown>;
      const where = `${table} row ${index + 1}`;
      if (!r || typeof r !== 'object') {
        errors.push(`${where}: not an object.`);
        return;
      }
      if (typeof r['id'] !== 'string' || !r['id']) errors.push(`${where}: missing id.`);
      else if (ids.has(r['id'])) errors.push(`${where}: duplicate id "${r['id']}".`);
      else ids.add(r['id']);
      if (DATED_TABLES.includes(table) && !isValidISODate(r['date'])) errors.push(`${where}: invalid date "${String(r['date'])}".`);
      for (const field of MONEY_FIELDS[table] ?? []) {
        if (!Number.isInteger(r[field])) errors.push(`${where}: "${field}" must be an integer amount in paise.`);
      }
    });
    if (errors.length > 25) return fail('Too many problems — the file appears to be corrupted.');
  }

  // Referential integrity: order items must belong to an order.
  const orderIds = new Set((file.data.orders ?? []).map((o) => o.id));
  const orphans = (file.data.orderItems ?? []).filter((i) => !orderIds.has(i.orderId)).length;
  if (orphans) warnings.push(`${orphans} order item(s) reference missing orders and will be ignored.`);
  if (orphans) file.data.orderItems = file.data.orderItems.filter((i) => orderIds.has(i.orderId));

  return { ok: errors.length === 0, errors, warnings, file: file as BackupFile, counts };
}
