import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <div class="empty" [class.compact]="compact">
      <div class="icon"><mat-icon>{{ icon }}</mat-icon></div>
      <h3>{{ title }}</h3>
      @if (message) {
        <p>{{ message }}</p>
      }
      <div class="actions"><ng-content></ng-content></div>
    </div>
  `,
  styles: [
    `
      .empty {
        text-align: center;
        padding: 48px 20px;
        color: var(--text-muted);
      }
      .empty.compact {
        padding: 24px 12px;
      }
      .icon {
        width: 64px;
        height: 64px;
        margin: 0 auto 12px;
        border-radius: 50%;
        background: var(--neutral-soft);
        display: grid;
        place-items: center;
      }
      .compact .icon {
        width: 44px;
        height: 44px;
      }
      .icon mat-icon {
        font-size: 30px;
        width: 30px;
        height: 30px;
        color: var(--text-muted);
      }
      .compact .icon mat-icon {
        font-size: 22px;
        width: 22px;
        height: 22px;
      }
      h3 {
        margin: 0 0 6px;
        color: var(--text);
        font-size: 1.05rem;
      }
      .compact h3 {
        font-size: 0.92rem;
      }
      p {
        margin: 0 auto;
        max-width: 420px;
        font-size: 0.88rem;
        line-height: 1.5;
      }
      .actions {
        margin-top: 16px;
        display: flex;
        gap: 8px;
        justify-content: center;
        flex-wrap: wrap;
      }
      .actions:empty {
        display: none;
      }
    `,
  ],
})
export class EmptyStateComponent {
  @Input() icon = 'inbox';
  @Input() title = 'Nothing here yet';
  @Input() message = '';
  @Input() compact = false;
}
