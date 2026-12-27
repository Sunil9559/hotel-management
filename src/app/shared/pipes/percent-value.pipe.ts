import { Pipe, PipeTransform } from '@angular/core';
import { formatPercent } from '../utilities/money.utils';

/** {{ margin | pct }} → "60.0%", or "—" when the value is undefined (e.g. zero revenue). */
@Pipe({ name: 'pct', standalone: true })
export class PercentValuePipe implements PipeTransform {
  transform(value: number | null | undefined, decimals = 1): string {
    return formatPercent(value, decimals);
  }
}
