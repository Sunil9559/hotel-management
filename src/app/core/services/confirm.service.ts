import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../shared/components/confirm-dialog/confirm-dialog.component';

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly dialog = inject(MatDialog);

  async confirm(data: ConfirmDialogData): Promise<boolean> {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
      data,
      width: '440px',
      autoFocus: data.requireText ? 'input' : 'first-tabbable',
    });
    return (await firstValueFrom(ref.afterClosed())) === true;
  }

  confirmDelete(what: string, detail = 'This action cannot be undone. All related financial totals will be recalculated.'): Promise<boolean> {
    return this.confirm({
      title: `Delete ${what}?`,
      message: detail,
      confirmText: 'Delete',
      tone: 'danger',
      icon: 'delete_outline',
    });
  }
}
