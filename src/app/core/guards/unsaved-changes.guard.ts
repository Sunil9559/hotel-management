import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmService } from '../services/confirm.service';

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** Asks before leaving a form with unsaved edits. */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) => {
  if (!component?.hasUnsavedChanges?.()) return true;
  return inject(ConfirmService).confirm({
    title: 'Discard unsaved changes?',
    message: 'You have changes that have not been saved. Leaving this page will discard them.',
    confirmText: 'Discard',
    cancelText: 'Keep editing',
    tone: 'warning',
  });
};
