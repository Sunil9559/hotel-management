import { Injectable, NgZone, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DatabaseService } from '../database/database.service';

/** Toast notifications for success and failure. */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly snackBar = inject(MatSnackBar);
  private readonly zone = inject(NgZone);

  success(message: string): void {
    this.open(message, 'toast-success', 3000);
  }

  info(message: string): void {
    this.open(message, 'toast-info', 3500);
  }

  warning(message: string): void {
    this.open(message, 'toast-warning', 5000);
  }

  error(message: string, error?: unknown): void {
    if (error) console.error(message, error);
    const detail = error ? DatabaseService.describeError(error) : '';
    this.open(detail && detail !== message ? `${message} ${detail}` : message, 'toast-error', 6000);
  }

  private open(message: string, panelClass: string, duration: number): void {
    this.zone.run(() =>
      this.snackBar.open(message, 'Dismiss', {
        duration,
        panelClass: ['app-toast', panelClass],
        horizontalPosition: 'right',
        verticalPosition: 'top',
      }),
    );
  }
}
