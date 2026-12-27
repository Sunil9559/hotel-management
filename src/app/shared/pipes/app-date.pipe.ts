import { Pipe, PipeTransform, inject } from '@angular/core';
import { FinanceStore } from '../../core/services/finance-store.service';
import { formatDate, formatDateTime } from '../utilities/date.utils';

/** Formats ISO dates using the date format chosen in Settings. {{ order.date | appDate }} / {{ ts | appDate:'datetime' }} */
@Pipe({ name: 'appDate', standalone: true, pure: false })
export class AppDatePipe implements PipeTransform {
  private readonly store = inject(FinanceStore);

  transform(value: string | null | undefined, mode: 'date' | 'datetime' = 'date'): string {
    const format = this.store.settings().dateFormat;
    return mode === 'datetime' ? formatDateTime(value, format) : formatDate(value, format);
  }
}
