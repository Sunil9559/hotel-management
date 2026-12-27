import { Component, Input } from '@angular/core';

const TONES: Record<string, string> = {
  // order status
  Pending: 'warning',
  'In Preparation': 'info',
  Ready: 'purple',
  Completed: 'success',
  Cancelled: 'danger',
  // payment status
  Paid: 'success',
  'Partially Paid': 'warning',
  Unpaid: 'danger',
  Refunded: 'neutral',
  // record status
  Active: 'success',
  Void: 'neutral',
  // ledger
  Investment: 'purple',
  Sale: 'success',
  Refund: 'danger',
  'Food Purchase': 'warning',
  'Operational Expense': 'danger',
  'Other Income': 'info',
  'Other Payment': 'neutral',
  Credit: 'success',
  Debit: 'danger',
};

export function toneFor(status: string): string {
  return TONES[status] ?? 'neutral';
}

@Component({
  selector: 'app-status-badge',
  standalone: true,
  template: `<span class="badge" [class]="'badge badge-' + (tone || toneFor(status))">{{ status }}</span>`,
  styles: [
    `
      .badge {
        display: inline-flex;
        align-items: center;
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 0.74rem;
        font-weight: 600;
        white-space: nowrap;
        line-height: 1.4;
      }
      .badge-success {
        background: var(--success-soft);
        color: var(--success);
      }
      .badge-danger {
        background: var(--danger-soft);
        color: var(--danger);
      }
      .badge-warning {
        background: var(--warning-soft);
        color: var(--warning);
      }
      .badge-info {
        background: var(--secondary-soft);
        color: var(--secondary);
      }
      .badge-purple {
        background: var(--purple-soft);
        color: var(--purple);
      }
      .badge-neutral {
        background: var(--neutral-soft);
        color: var(--text-muted);
      }
    `,
  ],
})
export class StatusBadgeComponent {
  @Input({ required: true }) status = '';
  @Input() tone = '';
  readonly toneFor = toneFor;
}
