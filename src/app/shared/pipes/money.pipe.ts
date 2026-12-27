import { Pipe, PipeTransform, inject } from '@angular/core';
import { FinanceStore } from '../../core/services/finance-store.service';
import { formatMoney } from '../utilities/money.utils';

/**
 * Formats integer paise as currency with Indian grouping: {{ 12000000 | money }} → ₹1,20,000.00
 * Usage: {{ value | money }}  {{ value | money:'compact' }}  {{ value | money:'whole' }}
 * Impure so a currency change in Settings re-renders immediately (formatting is cheap).
 */
@Pipe({ name: 'money', standalone: true, pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly store = inject(FinanceStore);

  transform(paise: number | null | undefined, mode: 'full' | 'compact' | 'whole' = 'full'): string {
    return formatMoney(paise ?? 0, {
      currency: this.store.settings().currency,
      compact: mode === 'compact',
      decimals: mode !== 'whole',
    });
  }
}
