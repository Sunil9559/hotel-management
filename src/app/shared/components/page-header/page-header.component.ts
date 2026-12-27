import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

export interface Breadcrumb {
  label: string;
  link?: string;
}

@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [RouterLink, MatIconModule],
  template: `
    <header class="page-header">
      <div class="titles">
        @if (breadcrumbs.length) {
          <nav class="crumbs" aria-label="Breadcrumb">
            @for (crumb of breadcrumbs; track crumb.label; let last = $last) {
              @if (crumb.link && !last) {
                <a [routerLink]="crumb.link">{{ crumb.label }}</a>
              } @else {
                <span>{{ crumb.label }}</span>
              }
              @if (!last) {
                <mat-icon>chevron_right</mat-icon>
              }
            }
          </nav>
        }
        <h1>
          @if (icon) {
            <span class="title-icon"><mat-icon>{{ icon }}</mat-icon></span>
          }
          {{ title }}
        </h1>
        @if (subtitle) {
          <p class="subtitle">{{ subtitle }}</p>
        }
      </div>
      <div class="actions">
        <ng-content></ng-content>
      </div>
    </header>
  `,
  styles: [
    `
      .page-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 20px;
      }
      h1 {
        margin: 0;
        font-size: 1.55rem;
        font-weight: 700;
        letter-spacing: -0.02em;
        display: flex;
        align-items: center;
        gap: 12px;
        color: var(--text);
      }
      .title-icon {
        width: 40px;
        height: 40px;
        border-radius: 12px;
        background: var(--secondary-soft);
        color: var(--secondary);
        display: grid;
        place-items: center;
      }
      .subtitle {
        margin: 6px 0 0;
        color: var(--text-muted);
        font-size: 0.92rem;
      }
      .crumbs {
        display: flex;
        align-items: center;
        gap: 2px;
        font-size: 0.8rem;
        color: var(--text-muted);
        margin-bottom: 6px;
      }
      .crumbs a {
        color: var(--secondary);
        text-decoration: none;
      }
      .crumbs a:hover {
        text-decoration: underline;
      }
      .crumbs mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .actions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        align-items: center;
      }
    `,
  ],
})
export class PageHeaderComponent {
  @Input({ required: true }) title = '';
  @Input() subtitle = '';
  @Input() icon = '';
  @Input() breadcrumbs: Breadcrumb[] = [];
}
