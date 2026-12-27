export type IdPrefix = 'INV' | 'ORD' | 'OIT' | 'PUR' | 'EXP' | 'TXN' | 'CAT' | 'SUP';

const ALPHABET = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function randomPart(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

/**
 * Human-readable unique id, e.g. ORD-261222-7K3FQ9.
 * 34^6 ≈ 1.5 billion combinations per prefix per day; repositories also use
 * `add` (not `put`) for new records, so a collision fails loudly instead of
 * overwriting.
 */
export function generateId(prefix: IdPrefix, now: Date = new Date()): string {
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${prefix}-${yy}${mm}${dd}-${randomPart(6)}`;
}

export function nowTimestamp(): string {
  return new Date().toISOString();
}
