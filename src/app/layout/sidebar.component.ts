import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FinanceStore } from '../core/services/finance-store.service';
import { NAV_ITEMS } from './navigation';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, MatIconModule, MatTooltipModule],
  template: `
    <aside class="sidebar" [class.collapsed]="collapsed">
      <div class="brand">
        @if (store.settings().logoDataUrl) {
          <img class="logo-img" [src]="store.settings().logoDataUrl" alt="Hotel logo" />
        } @else {
          <div class="logo"><mat-icon>apartment</mat-icon></div>
        }
        @if (!collapsed) {
          <div class="brand-text">
            <strong>{{ store.settings().hotelName || 'My Hotel' }}</strong>
            <span>Finance Portal</span>
          </div>
        }
      </div>

      <nav>
        @for (item of nav; track item.route) {
          <a
            class="nav-link"
            [routerLink]="item.route"
            routerLinkActive="active"
            [matTooltip]="collapsed ? item.label : ''"
            matTooltipPosition="right"
            (click)="navigate.emit()"
          >
            <mat-icon>{{ item.icon }}</mat-icon>
            @if (!collapsed) {
              <span>{{ item.label }}</span>
            }
          </a>
        }
      </nav>

      <div class="footer">
        @if (!collapsed) {
          <div class="storage-note">
            <mat-icon>storage</mat-icon>
            <span>Data is stored in this browser only. Back up regularly.</span>
          </div>
        }
        <button class="collapse-btn" type="button" (click)="toggle.emit()" [attr.aria-label]="collapsed ? 'Expand sidebar' : 'Collapse sidebar'">
          <mat-icon>{{ collapsed ? 'chevron_right' : 'chevron_left' }}</mat-icon>
          @if (!collapsed) {
            <span>Collapse</span>
          }
        </button>
      </div>
    </aside>
  `,
  styles: [
    `
      :host {
        display: block;
        height: 100%;
      }
      .sidebar {
        width: 256px;
        height: 100%;
        background: var(--sidebar-bg);
        color: var(--sidebar-text);
        display: flex;
        flex-direction: column;
        transition: width 0.2s ease;
        overflow: hidden;
      }
      .sidebar.collapsed {
        width: 72px;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 20px 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.07);
        min-height: 40px;
      }
      .logo,
      .logo-img {
        width: 40px;
        height: 40px;
        border-radius: 12px;
        flex-shrink: 0;
      }
      .logo {
        background: linear-gradient(135deg, #2563eb, #1e3a8a);
        display: grid;
        place-items: center;
        color: #fff;
      }
      .logo-img {
        object-fit: cover;
        background: #fff;
      }
      .brand-text {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .brand-text strong {
        color: #fff;
        font-size: 0.98rem;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .brand-text span {
        font-size: 0.74rem;
        opacity: 0.7;
      }
      nav {
        flex: 1;
        padding: 12px 10px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        overflow-y: auto;
      }
      .nav-link {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 10px 14px;
        border-radius: 10px;
        color: var(--sidebar-text);
        text-decoration: none;
        font-size: 0.9rem;
        font-weight: 500;
        white-space: nowrap;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .collapsed .nav-link {
        justify-content: center;
        padding: 10px 0;
      }
      .nav-link:hover {
        background: rgba(255, 255, 255, 0.06);
        color: #fff;
      }
      .nav-link.active {
        background: var(--sidebar-active);
        color: #fff;
        box-shadow: 0 4px 12px rgba(37, 99, 235, 0.35);
      }
      .footer {
        padding: 12px 10px 16px;
        border-top: 1px solid rgba(255, 255, 255, 0.07);
      }
      .storage-note {
        display: flex;
        gap: 8px;
        font-size: 0.72rem;
        line-height: 1.4;
        opacity: 0.75;
        padding: 0 6px 10px;
      }
      .storage-note mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        flex-shrink: 0;
      }
      .collapse-btn {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        background: rgba(255, 255, 255, 0.05);
        border: none;
        color: var(--sidebar-text);
        border-radius: 10px;
        padding: 8px;
        cursor: pointer;
        font: inherit;
        font-size: 0.82rem;
      }
      .collapse-btn:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #fff;
      }
    `,
  ],
})
export class SidebarComponent {
  @Input() collapsed = false;
  @Output() toggle = new EventEmitter<void>();
  @Output() navigate = new EventEmitter<void>();

  readonly store = inject(FinanceStore);
  readonly nav = NAV_ITEMS;
}
