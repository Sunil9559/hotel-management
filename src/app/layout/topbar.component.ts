import { Component, EventEmitter, Output, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FinanceStore } from '../core/services/finance-store.service';
import { PreferencesService } from '../core/services/preferences.service';
import { formatDate, todayISO } from '../shared/utilities/date.utils';

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
  template: `
    <header class="topbar">
      <button mat-icon-button class="menu-btn" (click)="menu.emit()" aria-label="Toggle navigation">
        <mat-icon>menu</mat-icon>
      </button>
      <div class="today">
        <mat-icon>calendar_today</mat-icon>
        <span>{{ today() }}</span>
      </div>
      <span class="spacer"></span>

      <button mat-flat-button color="primary" class="quick-add" [matMenuTriggerFor]="addMenu">
        <mat-icon>add</mat-icon> Quick Add
      </button>
      <mat-menu #addMenu="matMenu" xPosition="before">
        <a mat-menu-item routerLink="/orders/new"><mat-icon>receipt_long</mat-icon> New Order</a>
        <a mat-menu-item routerLink="/purchases/new"><mat-icon>shopping_basket</mat-icon> Food Purchase</a>
        <a mat-menu-item routerLink="/expenses/new"><mat-icon>payments</mat-icon> Expense</a>
        <a mat-menu-item routerLink="/investments/new"><mat-icon>account_balance</mat-icon> Investment</a>
      </mat-menu>

      <button mat-icon-button (click)="prefs.toggleTheme()" [matTooltip]="prefs.theme() === 'dark' ? 'Light mode' : 'Dark mode'">
        <mat-icon>{{ prefs.theme() === 'dark' ? 'light_mode' : 'dark_mode' }}</mat-icon>
      </button>
      <a mat-icon-button routerLink="/settings/backup" matTooltip="Backup & restore">
        <mat-icon>cloud_download</mat-icon>
      </a>
      <div class="hotel">
        <div class="avatar">{{ initials() }}</div>
        <div class="hotel-text">
          <strong>{{ store.settings().hotelName || 'My Hotel' }}</strong>
          <span>Administrator</span>
        </div>
      </div>
    </header>
  `,
  styles: [
    `
      .topbar {
        height: 64px;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 20px;
        background: var(--surface);
        border-bottom: 1px solid var(--border);
        position: sticky;
        top: 0;
        z-index: 20;
      }
      .today {
        display: flex;
        align-items: center;
        gap: 6px;
        color: var(--text-muted);
        font-size: 0.86rem;
      }
      .today mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .spacer {
        flex: 1;
      }
      .quick-add {
        margin-right: 4px;
      }
      .hotel {
        display: flex;
        align-items: center;
        gap: 10px;
        padding-left: 12px;
        margin-left: 4px;
        border-left: 1px solid var(--border);
      }
      .avatar {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: linear-gradient(135deg, #2563eb, #0f1f3d);
        color: #fff;
        display: grid;
        place-items: center;
        font-weight: 700;
        font-size: 0.8rem;
      }
      .hotel-text {
        display: flex;
        flex-direction: column;
        line-height: 1.2;
      }
      .hotel-text strong {
        font-size: 0.86rem;
        color: var(--text);
      }
      .hotel-text span {
        font-size: 0.72rem;
        color: var(--text-muted);
      }
      @media (max-width: 700px) {
        .topbar {
          padding: 0 8px;
        }
        .today,
        .hotel-text {
          display: none;
        }
        .hotel {
          border: none;
          padding-left: 0;
        }
      }
    `,
  ],
})
export class TopbarComponent {
  @Output() menu = new EventEmitter<void>();
  readonly store = inject(FinanceStore);
  readonly prefs = inject(PreferencesService);

  readonly today = computed(() => formatDate(todayISO(), 'd MMM yyyy'));
  readonly initials = computed(() =>
    (this.store.settings().hotelName || 'My Hotel')
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join(''),
  );
}
