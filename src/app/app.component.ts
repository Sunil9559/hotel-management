import { Component, OnInit, inject, signal } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { filter } from 'rxjs';
import { DatabaseService } from './core/database/database.service';
import { FinanceStore } from './core/services/finance-store.service';
import { PreferencesService } from './core/services/preferences.service';
import { SidebarComponent } from './layout/sidebar.component';
import { TopbarComponent } from './layout/topbar.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, TopbarComponent, MatProgressSpinnerModule, MatIconModule, MatButtonModule],
  template: `
    <div class="shell" [class.mobile]="isMobile()">
      @if (isMobile() && mobileOpen()) {
        <div class="backdrop" (click)="mobileOpen.set(false)"></div>
      }
      <app-sidebar
        class="sidebar-host"
        [class.open]="mobileOpen()"
        [collapsed]="!isMobile() && prefs.sidebarCollapsed()"
        (toggle)="isMobile() ? mobileOpen.set(false) : prefs.toggleSidebar()"
        (navigate)="isMobile() && mobileOpen.set(false)"
      ></app-sidebar>

      <div class="main">
        <app-topbar (menu)="isMobile() ? mobileOpen.set(!mobileOpen()) : prefs.toggleSidebar()"></app-topbar>
        <main class="content">
          @if (!supported) {
            <div class="state">
              <mat-icon class="state-icon error">error_outline</mat-icon>
              <h2>Browser storage unavailable</h2>
              <p>This application stores data in IndexedDB, which this browser does not support (or it is disabled, e.g. in some private modes).</p>
            </div>
          } @else if (store.loading() && !store.loaded()) {
            <div class="state">
              <mat-spinner diameter="44"></mat-spinner>
              <p>Loading your financial data…</p>
            </div>
          } @else if (store.error() && !store.loaded()) {
            <div class="state">
              <mat-icon class="state-icon error">cloud_off</mat-icon>
              <h2>Could not open the database</h2>
              <p>{{ store.error() }}</p>
              <button mat-flat-button color="primary" (click)="retry()"><mat-icon>refresh</mat-icon> Retry</button>
            </div>
          } @else {
            <router-outlet></router-outlet>
          }
        </main>
      </div>
    </div>
  `,
  styles: [
    `
      .shell {
        display: flex;
        height: 100vh;
        overflow: hidden;
      }
      .sidebar-host {
        flex-shrink: 0;
        height: 100vh;
      }
      .main {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        overflow-y: auto;
      }
      .content {
        flex: 1;
      }
      .mobile .sidebar-host {
        position: fixed;
        left: 0;
        top: 0;
        z-index: 1000;
        transform: translateX(-100%);
        transition: transform 0.2s ease;
      }
      .mobile .sidebar-host.open {
        transform: translateX(0);
        box-shadow: 0 0 40px rgba(0, 0, 0, 0.4);
      }
      .backdrop {
        position: fixed;
        inset: 0;
        background: rgba(2, 6, 23, 0.5);
        z-index: 999;
      }
      .state {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
        min-height: 60vh;
        text-align: center;
        color: var(--text-muted);
        padding: 24px;
      }
      .state h2 {
        color: var(--text);
        margin: 0;
      }
      .state p {
        max-width: 480px;
        margin: 0;
      }
      .state-icon {
        font-size: 48px;
        width: 48px;
        height: 48px;
      }
      .state-icon.error {
        color: var(--danger);
      }
    `,
  ],
})
export class AppComponent implements OnInit {
  readonly store = inject(FinanceStore);
  readonly prefs = inject(PreferencesService);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly router = inject(Router);

  readonly supported = DatabaseService.isSupported();
  readonly isMobile = signal(false);
  readonly mobileOpen = signal(false);

  constructor() {
    this.breakpoints
      .observe('(max-width: 960px)')
      .pipe(takeUntilDestroyed())
      .subscribe((state) => {
        this.isMobile.set(state.matches);
        if (!state.matches) this.mobileOpen.set(false);
      });
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => document.querySelector('.main')?.scrollTo({ top: 0 }));
  }

  ngOnInit(): void {
    if (this.supported) void this.store.init();
  }

  retry(): void {
    this.store.loading.set(true);
    void this.store.init();
  }
}
