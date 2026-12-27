import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';
import { Chart } from 'chart.js';

export type ThemeMode = 'light' | 'dark';

interface Preferences {
  theme: ThemeMode;
  sidebarCollapsed: boolean;
}

const STORAGE_KEY = 'hfp.preferences';
const DEFAULTS: Preferences = { theme: 'light', sidebarCollapsed: false };

/**
 * UI-only preferences kept in localStorage (never financial data).
 * Applies the light/dark theme class to <body> and keeps chart text colors in sync.
 */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly document = inject(DOCUMENT);

  readonly theme = signal<ThemeMode>(DEFAULTS.theme);
  readonly sidebarCollapsed = signal<boolean>(DEFAULTS.sidebarCollapsed);

  constructor() {
    const saved = this.read();
    this.theme.set(saved.theme);
    this.sidebarCollapsed.set(saved.sidebarCollapsed);

    effect(() => {
      const theme = this.theme();
      const body = this.document.body;
      body.classList.toggle('dark-theme', theme === 'dark');
      body.classList.toggle('light-theme', theme === 'light');
      Chart.defaults.color = theme === 'dark' ? '#cbd5e1' : '#475569';
      Chart.defaults.borderColor = theme === 'dark' ? 'rgba(148,163,184,0.15)' : 'rgba(15,23,42,0.08)';
      this.write({ theme, sidebarCollapsed: this.sidebarCollapsed() });
    });
  }

  toggleTheme(): void {
    this.theme.update((t) => (t === 'light' ? 'dark' : 'light'));
  }

  toggleSidebar(): void {
    this.sidebarCollapsed.update((c) => !c);
    this.write({ theme: this.theme(), sidebarCollapsed: this.sidebarCollapsed() });
  }

  private read(): Preferences {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULTS;
      const parsed = JSON.parse(raw) as Partial<Preferences>;
      return {
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        sidebarCollapsed: parsed.sidebarCollapsed === true,
      };
    } catch {
      return DEFAULTS;
    }
  }

  private write(p: Preferences): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch {
      /* storage unavailable: preferences simply won't persist */
    }
  }
}
