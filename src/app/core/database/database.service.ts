import { Injectable, InjectionToken, inject } from '@angular/core';
import { AppDatabase, DATABASE_NAME } from './app-database';

/** Lets tests substitute an isolated database name. */
export const DATABASE_NAME_TOKEN = new InjectionToken<string>('DATABASE_NAME', {
  providedIn: 'root',
  factory: () => DATABASE_NAME,
});

/**
 * Owns the single Dexie instance. Only classes in core/database and the
 * Dexie repositories may use it — components never touch IndexedDB directly.
 */
@Injectable({ providedIn: 'root' })
export class DatabaseService {
  readonly db = new AppDatabase(inject(DATABASE_NAME_TOKEN));

  /** True when the browser supports IndexedDB at all. */
  static isSupported(): boolean {
    return typeof indexedDB !== 'undefined';
  }

  /** Converts Dexie / IndexedDB errors into a message a user can act on. */
  static describeError(error: unknown): string {
    const err = error as { name?: string; message?: string; inner?: { name?: string } } | null;
    const name = err?.name ?? err?.inner?.name ?? '';
    switch (name) {
      case 'QuotaExceededError':
        return 'Browser storage is full. Download a backup and free up space.';
      case 'ConstraintError':
        return 'A record with the same unique value already exists.';
      case 'VersionError':
        return 'The stored database is newer than this app. Reload the page or update the app.';
      case 'InvalidStateError':
      case 'MissingAPIError':
        return 'Browser storage is unavailable (private mode or storage disabled).';
      case 'DatabaseClosedError':
        return 'The database was closed. Please reload the page.';
      default:
        return err?.message || 'An unexpected storage error occurred.';
    }
  }
}
