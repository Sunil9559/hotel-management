import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { BackupValidation } from '../../core/services/backup-validator';
import { BackupService } from '../../core/services/backup.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { DemoDataService } from '../../core/services/demo-data.service';
import { ExportService } from '../../core/services/export.service';
import { FinanceStore } from '../../core/services/finance-store.service';
import { NotificationService } from '../../core/services/notification.service';
import { ReportService } from '../../core/services/report.service';
import { TransactionRepository } from '../../core/repositories/repositories';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { AppDatePipe } from '../../shared/pipes/app-date.pipe';

@Component({
  selector: 'app-backup',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatButtonToggleModule, MatIconModule, MatProgressBarModule, PageHeaderComponent, AppDatePipe],
  template: `
    <div class="page backup-page">
      <app-page-header title="Data Backup & Restore" icon="backup" [breadcrumbs]="[{ label: 'Settings', link: '/settings' }, { label: 'Backup & Restore' }]"></app-page-header>

      @if (busy()) {
        <mat-progress-bar mode="indeterminate" class="mb-16"></mat-progress-bar>
      }

      <div class="notice warning mb-20">
        <mat-icon>storage</mat-icon>
        <div>
          <strong>Your data lives only in this browser, on this device.</strong>
          It is stored in IndexedDB: it is not synchronized to other devices or browsers, it is not a server-grade or centralized backup, and clearing browser data
          (or using private browsing) erases it. Download a JSON backup regularly and keep it somewhere safe.
        </div>
      </div>

      <div class="stats">
        <div class="stat"><span>Investments</span><strong>{{ store.investments().length }}</strong></div>
        <div class="stat"><span>Orders</span><strong>{{ store.orders().length }}</strong></div>
        <div class="stat"><span>Food purchases</span><strong>{{ store.purchases().length }}</strong></div>
        <div class="stat"><span>Expenses</span><strong>{{ store.expenses().length }}</strong></div>
        <div class="stat"><span>Ledger entries</span><strong>{{ store.transactions().length }}</strong></div>
        <div class="stat"><span>Last backup</span><strong class="small">{{ lastBackup() ? (lastBackup() | appDate: 'datetime') : 'Never' }}</strong></div>
      </div>

      <div class="grid-2 mt-16">
        <div class="card">
          <h3><mat-icon>download</mat-icon> Export</h3>
          <p class="muted">Full backup of every table (JSON) — the only format that can be restored.</p>
          <div class="actions">
            <button mat-flat-button color="primary" (click)="download()" [disabled]="busy()"><mat-icon>file_download</mat-icon> Download full backup (JSON)</button>
            <button mat-stroked-button (click)="exportExcel()" [disabled]="busy()"><mat-icon>table_view</mat-icon> Export all data (Excel)</button>
          </div>
        </div>

        <div class="card">
          <h3><mat-icon>upload</mat-icon> Import / Restore</h3>
          <p class="muted">Choose a backup file. It is validated before anything changes.</p>
          <label class="file">
            <input type="file" accept="application/json,.json" (change)="pick($event)" hidden />
            <span><mat-icon>folder_open</mat-icon> Choose backup file…</span>
          </label>
          @if (fileName()) {
            <div class="mt-16 muted small">Selected: <strong>{{ fileName() }}</strong></div>
          }
          @if (validation(); as v) {
            @if (!v.ok) {
              <div class="form-errors mt-16">
                <strong>This backup cannot be restored:</strong>
                <ul>
                  @for (e of v.errors; track e) {
                    <li>{{ e }}</li>
                  }
                </ul>
              </div>
            } @else {
              <div class="preview mt-16">
                <div><strong>Backup from {{ v.file!.exportedAt | appDate: 'datetime' }}</strong> (schema v{{ v.file!.schemaVersion }})</div>
                <div class="muted small">{{ counts() }}</div>
                @for (w of v.warnings; track w) {
                  <div class="text-warning small">⚠ {{ w }}</div>
                }
                <div class="mode mt-16">
                  <mat-button-toggle-group [value]="mode()" (change)="mode.set($event.value)">
                    <mat-button-toggle value="replace">Replace all data</mat-button-toggle>
                    <mat-button-toggle value="merge">Merge (add / update)</mat-button-toggle>
                  </mat-button-toggle-group>
                </div>
                <p class="muted small">
                  {{ mode() === 'replace' ? 'Everything currently stored is deleted and replaced by the backup.' : 'Records in the backup are added; records with the same ID are overwritten. Nothing is deleted.' }}
                </p>
                <button mat-flat-button color="primary" (click)="restore()" [disabled]="busy()"><mat-icon>restore</mat-icon> Restore backup</button>
              </div>
            }
          }
        </div>

        <div class="card">
          <h3><mat-icon>science</mat-icon> Demo data</h3>
          <p class="muted">Load ~4 months of sample orders, purchases, expenses and investments to explore the portal. Demo records are tagged and can be removed without touching your own records.</p>
          <div class="actions">
            <button mat-stroked-button color="primary" (click)="loadDemo()" [disabled]="busy()"><mat-icon>auto_awesome</mat-icon> Load demo data</button>
            <button mat-stroked-button (click)="removeDemo()" [disabled]="busy()"><mat-icon>cleaning_services</mat-icon> Remove demo data</button>
          </div>
        </div>

        <div class="card">
          <h3><mat-icon>build</mat-icon> Maintenance</h3>
          <p class="muted">Regenerate every ledger entry from its source record. Use it if transactions ever look out of sync.</p>
          <div class="actions">
            <button mat-stroked-button (click)="rebuild()" [disabled]="busy()"><mat-icon>sync</mat-icon> Rebuild ledger</button>
          </div>
        </div>

        <div class="card danger-zone span-2">
          <h3><mat-icon>warning</mat-icon> Danger zone</h3>
          <p class="muted">Permanently delete every record from this browser and start with a clean database. Default categories and settings are restored. Download a backup first.</p>
          <button mat-flat-button color="warn" (click)="clearAll()" [disabled]="busy()"><mat-icon>delete_forever</mat-icon> Clear all data</button>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .backup-page {
        max-width: 1100px;
      }
      h3 {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 0 6px;
        font-size: 1.02rem;
      }
      h3 mat-icon {
        color: var(--secondary);
      }
      .danger-zone h3 mat-icon {
        color: var(--danger);
      }
      .danger-zone {
        border-color: var(--danger-soft);
      }
      .actions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      .stats {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 12px;
      }
      .stat {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .stat span {
        color: var(--text-muted);
        font-size: 0.78rem;
      }
      .stat strong {
        font-size: 1.3rem;
      }
      .stat strong.small,
      .small {
        font-size: 0.82rem;
      }
      .file span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 8px 16px;
        border: 1px dashed var(--secondary);
        border-radius: 10px;
        color: var(--secondary);
        cursor: pointer;
        font-weight: 500;
      }
      .preview {
        background: var(--surface-2);
        border-radius: 10px;
        padding: 14px;
      }
    `,
  ],
})
export class BackupComponent {
  readonly store = inject(FinanceStore);
  private readonly backup = inject(BackupService);
  private readonly demo = inject(DemoDataService);
  private readonly ledger = inject(TransactionRepository);
  private readonly exporter = inject(ExportService);
  private readonly reports = inject(ReportService);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);

  readonly busy = signal(false);
  readonly fileName = signal('');
  readonly validation = signal<BackupValidation | null>(null);
  readonly mode = signal<'replace' | 'merge'>('replace');
  readonly lastBackup = signal(this.backup.lastBackupAt());

  readonly counts = computed(() => {
    const c = this.validation()?.counts;
    if (!c) return '';
    return `${c.investments} investments · ${c.orders} orders · ${c.purchases} purchases · ${c.expenses} expenses · ${c.transactions} ledger entries`;
  });

  async download(): Promise<void> {
    await this.run(async () => {
      await this.backup.downloadBackup();
      this.lastBackup.set(this.backup.lastBackupAt());
    }, 'Backup downloaded.');
  }

  async exportExcel(): Promise<void> {
    await this.run(async () => {
      const doc = this.reports.build('transactions', null, this.store.dataset(), this.store.settings());
      await this.exporter.exportExcel(doc, this.store.dataset(), this.store.settings());
    }, 'Excel workbook downloaded.');
  }

  async pick(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.fileName.set(file.name);
    this.validation.set(await this.backup.readFile(file));
  }

  async restore(): Promise<void> {
    const v = this.validation();
    if (!v?.ok || !v.file) return;
    const replace = this.mode() === 'replace';
    const ok = await this.confirm.confirm({
      title: replace ? 'Replace all data with this backup?' : 'Merge this backup into your data?',
      message: replace ? 'All current records will be deleted and replaced. Download a backup of the current data first if you might need it.' : 'Records from the backup will be added or overwritten by ID.',
      confirmText: 'Restore',
      tone: replace ? 'danger' : 'primary',
      requireText: replace ? 'RESTORE' : undefined,
    });
    if (!ok) return;
    await this.run(async () => {
      await this.backup.restore(v.file!, this.mode());
      this.validation.set(null);
      this.fileName.set('');
    }, 'Backup restored. All figures recalculated.');
  }

  async loadDemo(): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Load demo data?',
      message: 'About 4 months of sample records will be added alongside your data. You can remove them later with "Remove demo data".',
      confirmText: 'Load demo data',
      tone: 'primary',
      icon: 'science',
    });
    if (ok) await this.run(() => this.demo.load(), 'Demo data loaded.');
  }

  async removeDemo(): Promise<void> {
    const ok = await this.confirm.confirm({ title: 'Remove demo data?', message: 'Only records created by "Load demo data" are deleted.', confirmText: 'Remove', tone: 'warning' });
    if (!ok) return;
    await this.run(async () => {
      const n = await this.backup.removeDemoData();
      this.notify.info(`${n} demo records removed.`);
    });
  }

  async rebuild(): Promise<void> {
    await this.run(async () => {
      const n = await this.ledger.rebuildLedger();
      this.notify.info(`Ledger rebuilt: ${n} generated entries.`);
    });
  }

  async clearAll(): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Clear ALL data?',
      message: 'Every investment, order, purchase, expense, transaction, supplier and setting in this browser will be permanently deleted. This cannot be undone.',
      confirmText: 'Delete everything',
      tone: 'danger',
      icon: 'delete_forever',
      requireText: 'DELETE',
    });
    if (ok) await this.run(() => this.backup.clearAll(), 'All data cleared. You are starting with a clean database.');
  }

  private async run(action: () => Promise<void>, success?: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await action();
      if (success) this.notify.success(success);
    } catch (err) {
      this.notify.error('The operation failed.', err);
    } finally {
      this.busy.set(false);
    }
  }
}
