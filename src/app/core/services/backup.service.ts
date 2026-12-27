import { Injectable, inject } from '@angular/core';
import { BACKUP_APP_ID, BackupFile } from '../models';
import { DataManagementRepository } from '../repositories/repositories';
import { downloadBlob, fileStamp, slugify } from '../../shared/utilities/download.utils';
import { BackupValidation, validateBackup } from './backup-validator';
import { FinanceStore } from './finance-store.service';

const LAST_BACKUP_KEY = 'hfp.lastBackupAt';

@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly repo = inject(DataManagementRepository);
  private readonly store = inject(FinanceStore);

  async createBackup(): Promise<BackupFile> {
    return {
      app: BACKUP_APP_ID,
      schemaVersion: this.repo.schemaVersion(),
      exportedAt: new Date().toISOString(),
      data: await this.repo.exportSnapshot(),
    };
  }

  async downloadBackup(): Promise<void> {
    const backup = await this.createBackup();
    const json = JSON.stringify(backup, null, 2);
    downloadBlob(new Blob([json], { type: 'application/json' }), `${slugify(this.store.settings().hotelName)}_backup_${fileStamp()}.json`);
    try {
      localStorage.setItem(LAST_BACKUP_KEY, backup.exportedAt);
    } catch {
      /* ignore */
    }
  }

  lastBackupAt(): string | null {
    try {
      return localStorage.getItem(LAST_BACKUP_KEY);
    } catch {
      return null;
    }
  }

  async readFile(file: File): Promise<BackupValidation> {
    if (file.size > 50 * 1024 * 1024) return { ok: false, errors: ['The file is larger than 50 MB.'], warnings: [] };
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      return { ok: false, errors: ['The file is not valid JSON.'], warnings: [] };
    }
    return validateBackup(parsed, this.repo.schemaVersion());
  }

  restore(backup: BackupFile, mode: 'replace' | 'merge'): Promise<void> {
    return this.repo.restoreSnapshot(backup.data, mode);
  }

  clearAll(): Promise<void> {
    return this.repo.clearAll();
  }

  removeDemoData(): Promise<number> {
    return this.repo.removeDemoData();
  }
}
