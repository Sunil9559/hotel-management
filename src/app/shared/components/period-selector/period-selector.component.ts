import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { DateRange, PERIOD_PRESET_LABELS, PeriodPreset, resolvePreset, todayISO } from '../../utilities/date.utils';

export interface PeriodSelection {
  preset: PeriodPreset;
  custom: DateRange | null;
}

export function rangeForSelection(selection: PeriodSelection, financialYearStartMonth: number): DateRange | null {
  return resolvePreset(selection.preset, { custom: selection.custom, financialYearStartMonth });
}

/** Period picker: quick toggles (wide screens) or a select, plus a custom date range. */
@Component({
  selector: 'app-period-selector',
  standalone: true,
  imports: [FormsModule, MatButtonToggleModule, MatSelectModule, MatFormFieldModule, MatInputModule],
  template: `
    <div class="period">
      @if (mode === 'toggle') {
        <mat-button-toggle-group class="toggles" [value]="selection.preset" (change)="setPreset($event.value)" hideSingleSelectionIndicator>
          @for (p of presets; track p) {
            <mat-button-toggle [value]="p">{{ labels[p] }}</mat-button-toggle>
          }
        </mat-button-toggle-group>
      }
      @if (true) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="preset" [class.mobile-only]="mode === 'toggle'">
          <mat-label>Period</mat-label>
          <mat-select [value]="selection.preset" (valueChange)="setPreset($event)">
            @for (p of presets; track p) {
              <mat-option [value]="p">{{ labels[p] }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }
      @if (selection.preset === 'custom') {
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="date">
          <mat-label>From</mat-label>
          <input matInput type="date" [ngModel]="selection.custom?.start" (ngModelChange)="setCustom('start', $event)" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="date">
          <mat-label>To</mat-label>
          <input matInput type="date" [ngModel]="selection.custom?.end" (ngModelChange)="setCustom('end', $event)" />
        </mat-form-field>
      }
    </div>
  `,
  styles: [
    `
      .period {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: center;
      }
      .toggles {
        flex-wrap: wrap;
        border-radius: 10px;
      }
      .preset {
        width: 200px;
      }
      .date {
        width: 160px;
      }
      .mobile-only {
        display: none;
      }
      @media (max-width: 900px) {
        .toggles {
          display: none;
        }
        .mobile-only {
          display: inline-flex;
        }
      }
    `,
  ],
})
export class PeriodSelectorComponent {
  @Input() selection: PeriodSelection = { preset: 'this-month', custom: null };
  @Input() presets: PeriodPreset[] = ['today', 'this-week', 'this-month', 'this-year', 'custom'];
  @Input() mode: 'toggle' | 'select' = 'select';
  @Output() selectionChange = new EventEmitter<PeriodSelection>();

  readonly labels = PERIOD_PRESET_LABELS;

  setPreset(preset: PeriodPreset): void {
    const today = todayISO();
    const custom = preset === 'custom' ? this.selection.custom ?? { start: today, end: today } : this.selection.custom;
    this.selection = { preset, custom };
    this.selectionChange.emit(this.selection);
  }

  setCustom(edge: 'start' | 'end', value: string): void {
    if (!value) return;
    const today = todayISO();
    const current = this.selection.custom ?? { start: today, end: today };
    this.selection = { preset: 'custom', custom: { ...current, [edge]: value } };
    this.selectionChange.emit(this.selection);
  }
}
