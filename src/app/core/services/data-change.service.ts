import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';

export type DataEntity =
  | 'investments'
  | 'orders'
  | 'purchases'
  | 'expenses'
  | 'transactions'
  | 'categories'
  | 'suppliers'
  | 'settings';

export const ALL_ENTITIES: DataEntity[] = [
  'investments',
  'orders',
  'purchases',
  'expenses',
  'transactions',
  'categories',
  'suppliers',
  'settings',
];

/**
 * Repositories announce committed writes here. The FinanceStore listens and
 * reloads, so every page, card, chart and report re-renders from fresh data.
 */
@Injectable({ providedIn: 'root' })
export class DataChangeService {
  private readonly subject = new Subject<DataEntity[]>();
  readonly changes$: Observable<DataEntity[]> = this.subject.asObservable();

  notify(...entities: DataEntity[]): void {
    this.subject.next(entities.length ? entities : ALL_ENTITIES);
  }
}
