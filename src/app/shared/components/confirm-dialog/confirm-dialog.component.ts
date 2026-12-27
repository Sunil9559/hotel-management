import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

export interface ConfirmDialogData {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'danger' | 'primary' | 'warning';
  icon?: string;
  /** When set, the user must type this text to enable the confirm button. */
  requireText?: string;
}

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule],
  template: `
    <div class="confirm" [class]="'tone-' + (data.tone ?? 'danger')">
      <div class="confirm-icon">
        <mat-icon>{{ data.icon ?? (data.tone === 'primary' ? 'help_outline' : 'warning_amber') }}</mat-icon>
      </div>
      <h2 mat-dialog-title>{{ data.title }}</h2>
      <mat-dialog-content>
        <p class="message">{{ data.message }}</p>
        @if (data.requireText) {
          <mat-form-field appearance="outline" class="w-100">
            <mat-label>Type {{ data.requireText }} to confirm</mat-label>
            <input matInput [(ngModel)]="typed" autocomplete="off" />
          </mat-form-field>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-stroked-button (click)="ref.close(false)">{{ data.cancelText ?? 'Cancel' }}</button>
        <button
          mat-flat-button
          [color]="data.tone === 'primary' ? 'primary' : 'warn'"
          [disabled]="!!data.requireText && typed !== data.requireText"
          (click)="ref.close(true)"
        >
          {{ data.confirmText ?? 'Delete' }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [
    `
      .confirm {
        padding-top: 20px;
        text-align: center;
        max-width: 440px;
      }
      .confirm-icon {
        width: 56px;
        height: 56px;
        margin: 0 auto;
        border-radius: 50%;
        display: grid;
        place-items: center;
      }
      .confirm-icon mat-icon {
        font-size: 30px;
        width: 30px;
        height: 30px;
      }
      .tone-danger .confirm-icon {
        background: var(--danger-soft);
        color: var(--danger);
      }
      .tone-warning .confirm-icon {
        background: var(--warning-soft);
        color: var(--warning);
      }
      .tone-primary .confirm-icon {
        background: var(--secondary-soft);
        color: var(--secondary);
      }
      .message {
        color: var(--text-muted);
        line-height: 1.5;
        white-space: pre-line;
      }
      .w-100 {
        width: 100%;
      }
      mat-dialog-actions {
        padding: 8px 24px 20px;
      }
    `,
  ],
})
export class ConfirmDialogComponent {
  readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<ConfirmDialogComponent, boolean>);
  typed = '';
}
