import { Signal, computed, inject } from '@angular/core';
import { ChartTheme } from '../../shared/utilities/chart.utils';
import { FinanceStore } from './finance-store.service';
import { PreferencesService } from './preferences.service';

/** Call in an injection context: returns the current chart theme as a signal (light/dark + currency). */
export function injectChartTheme(): Signal<ChartTheme> {
  const prefs = inject(PreferencesService);
  const store = inject(FinanceStore);
  return computed(() => ({ dark: prefs.theme() === 'dark', currency: store.settings().currency }));
}
