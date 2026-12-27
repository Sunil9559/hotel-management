import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { debounceTime } from 'rxjs';
import { PERIOD_PRESET_LABELS, PeriodPreset } from '../../utilities/date.utils';
import { EMPTY_LIST_FILTER, ListFilterValue, isFilterActive } from '../../utilities/filter.utils';

/** Reusable filter bar for list pages: search, period, category, two status filters, amount range. */
@Component({
  selector: 'app-list-filter',
  standalone: true,
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatIconModule, MatButtonModule],
  template: `
    <form class="filter-bar" [formGroup]="form">
      <mat-form-field appearance="outline" class="search" subscriptSizing="dynamic">
        <mat-icon matPrefix>search</mat-icon>
        <mat-label>Search</mat-label>
        <input matInput formControlName="search" [placeholder]="searchPlaceholder" />
      </mat-form-field>

      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Period</mat-label>
        <mat-select formControlName="preset">
          @for (p of presets; track p) {
            <mat-option [value]="p">{{ labels[p] }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      @if (form.controls.preset.value === 'custom') {
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>From</mat-label>
          <input matInput type="date" formControlName="from" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>To</mat-label>
          <input matInput type="date" formControlName="to" />
        </mat-form-field>
      }

      @if (categories.length) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ categoryLabel }}</mat-label>
          <mat-select formControlName="category">
            <mat-option value="">All</mat-option>
            @for (c of categories; track c) {
              <mat-option [value]="c">{{ c }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }

      @if (statuses.length) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ statusLabel }}</mat-label>
          <mat-select formControlName="status">
            <mat-option value="">All</mat-option>
            @for (s of statuses; track s) {
              <mat-option [value]="s">{{ s }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }

      @if (statuses2.length) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ status2Label }}</mat-label>
          <mat-select formControlName="status2">
            <mat-option value="">All</mat-option>
            @for (s of statuses2; track s) {
              <mat-option [value]="s">{{ s }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }

      @if (showAmount) {
        <mat-form-field appearance="outline" class="amount" subscriptSizing="dynamic">
          <mat-label>Min ₹</mat-label>
          <input matInput type="number" min="0" formControlName="min" />
        </mat-form-field>
        <mat-form-field appearance="outline" class="amount" subscriptSizing="dynamic">
          <mat-label>Max ₹</mat-label>
          <input matInput type="number" min="0" formControlName="max" />
        </mat-form-field>
      }

      @if (active) {
        <button mat-stroked-button type="button" class="clear" (click)="clear()">
          <mat-icon>filter_alt_off</mat-icon> Clear
        </button>
      }
    </form>
  `,
  styles: [
    `
      .filter-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: center;
      }
      mat-form-field {
        width: 170px;
      }
      .search {
        flex: 1 1 240px;
        min-width: 200px;
      }
      .amount {
        width: 110px;
      }
      .clear {
        height: 48px;
      }
      @media (max-width: 600px) {
        mat-form-field,
        .search {
          width: 100%;
          flex: 1 1 100%;
        }
        .amount {
          flex: 1 1 calc(50% - 5px);
        }
      }
    `,
  ],
})
export class ListFilterComponent implements OnInit {
  @Input() searchPlaceholder = 'Type to search…';
  @Input() categoryLabel = 'Category';
  @Input() categories: string[] = [];
  @Input() statusLabel = 'Status';
  @Input() statuses: string[] = [];
  @Input() status2Label = 'Payment';
  @Input() statuses2: string[] = [];
  @Input() showAmount = true;
  @Output() filterChange = new EventEmitter<ListFilterValue>();

  readonly labels = PERIOD_PRESET_LABELS;
  readonly presets: PeriodPreset[] = ['all', 'today', 'yesterday', 'this-week', 'last-week', 'this-month', 'last-month', 'this-year', 'last-year', 'this-fy', 'custom'];

  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly form = this.fb.nonNullable.group({
    search: '',
    preset: 'all' as PeriodPreset,
    from: '',
    to: '',
    category: '',
    status: '',
    status2: '',
    min: null as number | null,
    max: null as number | null,
  });
  active = false;

  ngOnInit(): void {
    this.form.valueChanges.pipe(debounceTime(200), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const value = this.form.getRawValue() as ListFilterValue;
      this.active = isFilterActive(value);
      this.filterChange.emit(value);
    });
  }

  clear(): void {
    this.form.reset({ ...EMPTY_LIST_FILTER });
  }
}
