import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

export type Tone = 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'info' | 'neutral' | 'purple';

@Component({
  selector: 'app-stat-card',
  standalone: true,
  imports: [MatIconModule, MatTooltipModule, RouterLink],
  template: `
    <div class="stat-card" [class]="'tone-' + tone" [class.clickable]="!!link" [routerLink]="link || null">
      <div class="top">
        <span class="label">
          {{ label }}
          @if (tooltip) {
            <mat-icon class="info" [matTooltip]="tooltip">info_outline</mat-icon>
          }
        </span>
        <span class="icon"><mat-icon>{{ icon }}</mat-icon></span>
      </div>
      <div class="value" [class.negative]="negative">{{ value }}</div>
      <div class="bottom">
        @if (change !== undefined) {
          @if (change === null) {
            <span class="change neutral">New this period</span>
          } @else {
            <span class="change" [class.good]="isGood()" [class.bad]="isBad()">
              <mat-icon>{{ change > 0 ? 'trending_up' : change < 0 ? 'trending_down' : 'trending_flat' }}</mat-icon>
              {{ change > 0 ? '+' : '' }}{{ change.toFixed(1) }}%
            </span>
          }
        }
        @if (hint) {
          <span class="hint">{{ hint }}</span>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .stat-card {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        padding: 18px 18px 16px;
        box-shadow: var(--shadow-sm);
        height: 100%;
        box-sizing: border-box;
        position: relative;
        overflow: hidden;
        transition: transform 0.15s ease, box-shadow 0.15s ease;
      }
      .stat-card::before {
        content: '';
        position: absolute;
        inset: 0 auto 0 0;
        width: 4px;
        background: var(--accent);
      }
      .stat-card.clickable {
        cursor: pointer;
      }
      .stat-card.clickable:hover {
        transform: translateY(-2px);
        box-shadow: var(--shadow-md);
      }
      .top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 8px;
      }
      .label {
        color: var(--text-muted);
        font-size: 0.82rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .info {
        font-size: 15px;
        width: 15px;
        height: 15px;
        cursor: help;
      }
      .icon {
        width: 40px;
        height: 40px;
        border-radius: 12px;
        display: grid;
        place-items: center;
        background: var(--accent-soft);
        color: var(--accent);
        flex-shrink: 0;
      }
      .value {
        font-size: 1.55rem;
        font-weight: 700;
        margin: 6px 0 8px;
        color: var(--text);
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
        word-break: break-word;
      }
      .value.negative {
        color: var(--danger);
      }
      .bottom {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 0.78rem;
        min-height: 20px;
      }
      .hint {
        color: var(--text-muted);
      }
      .change {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 2px 8px;
        border-radius: 999px;
        font-weight: 600;
        background: var(--neutral-soft);
        color: var(--text-muted);
      }
      .change mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
      }
      .change.good {
        background: var(--success-soft);
        color: var(--success);
      }
      .change.bad {
        background: var(--danger-soft);
        color: var(--danger);
      }
      .tone-primary {
        --accent: var(--primary-accent);
        --accent-soft: var(--primary-soft);
      }
      .tone-secondary,
      .tone-info {
        --accent: var(--secondary);
        --accent-soft: var(--secondary-soft);
      }
      .tone-success {
        --accent: var(--success);
        --accent-soft: var(--success-soft);
      }
      .tone-danger {
        --accent: var(--danger);
        --accent-soft: var(--danger-soft);
      }
      .tone-warning {
        --accent: var(--warning);
        --accent-soft: var(--warning-soft);
      }
      .tone-purple {
        --accent: var(--purple);
        --accent-soft: var(--purple-soft);
      }
      .tone-neutral {
        --accent: var(--text-muted);
        --accent-soft: var(--neutral-soft);
      }
    `,
  ],
})
export class StatCardComponent {
  @Input({ required: true }) label = '';
  @Input({ required: true }) value = '';
  @Input() icon = 'insights';
  @Input() tone: Tone = 'primary';
  @Input() hint = '';
  @Input() tooltip = '';
  @Input() link: string | null = null;
  @Input() negative = false;
  /** Percent change vs previous period. undefined = hide, null = no comparable data. */
  @Input() change: number | null | undefined = undefined;
  /** Whether an increase is good (revenue) or bad (expenses). */
  @Input() higherIsBetter = true;

  isGood(): boolean {
    const c = this.change ?? 0;
    return this.higherIsBetter ? c > 0 : c < 0;
  }

  isBad(): boolean {
    const c = this.change ?? 0;
    return this.higherIsBetter ? c < 0 : c > 0;
  }
}
