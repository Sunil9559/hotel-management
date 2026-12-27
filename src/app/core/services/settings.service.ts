import { Injectable, computed, inject } from '@angular/core';
import { AppSettings } from '../models';
import { SettingsRepository } from '../repositories/repositories';
import { FinanceStore } from './finance-store.service';

/** Read access to settings (as signals) and a single save entry point. */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly store = inject(FinanceStore);
  private readonly repo = inject(SettingsRepository);

  readonly settings = this.store.settings;
  readonly revenueRules = this.store.revenueRules;
  readonly currency = computed(() => this.settings().currency);
  readonly dateFormat = computed(() => this.settings().dateFormat);
  readonly hotelName = computed(() => this.settings().hotelName || 'My Hotel');

  save(changes: Partial<AppSettings>): Promise<AppSettings> {
    return this.repo.save(changes);
  }
}
