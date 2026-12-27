import { AfterViewInit, Component, EventEmitter, Input, OnChanges, Output, ViewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSort, MatSortModule, Sort } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AppDatePipe } from '../../pipes/app-date.pipe';
import { MoneyPipe } from '../../pipes/money.pipe';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { StatusBadgeComponent } from '../status-badge/status-badge.component';

export type ColumnType = 'text' | 'money' | 'date' | 'datetime' | 'badge' | 'number' | 'link';

export interface TableColumn<T> {
  key: string;
  label: string;
  type?: ColumnType;
  value: (row: T) => string | number | null | undefined;
  /** Optional muted second line under the value. */
  sub?: (row: T) => string;
  sortable?: boolean;
  align?: 'start' | 'end' | 'center';
  /** Hidden on narrow screens. */
  hideOnMobile?: boolean;
  /** Extra class per cell, e.g. 'text-success'. */
  cellClass?: (row: T) => string;
}

export type RowAction = 'view' | 'edit' | 'delete';

@Component({
  selector: 'app-data-table',
  standalone: true,
  imports: [
    RouterLink,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatTooltipModule,
    MatProgressBarModule,
    MoneyPipe,
    AppDatePipe,
    StatusBadgeComponent,
    EmptyStateComponent,
  ],
  template: `
    <div class="table-wrap">
      @if (loading) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }
      <div class="scroll">
        <table mat-table [dataSource]="dataSource" matSort [matSortActive]="sortKey" [matSortDirection]="sortDirection" (matSortChange)="sortChange.emit($event)">
          @for (col of columns; track col.key) {
            <ng-container [matColumnDef]="col.key">
              <th mat-header-cell *matHeaderCellDef mat-sort-header [disabled]="col.sortable === false" [class]="cellAlign(col)" [class.hide-mobile]="col.hideOnMobile">
                {{ col.label }}
              </th>
              <td mat-cell *matCellDef="let row" [class]="cellAlign(col) + ' ' + (col.cellClass ? col.cellClass(row) : '')" [class.hide-mobile]="col.hideOnMobile">
                @switch (col.type ?? 'text') {
                  @case ('money') {
                    <span class="num">{{ asNumber(col.value(row)) | money }}</span>
                  }
                  @case ('date') {
                    <span class="nowrap">{{ asString(col.value(row)) | appDate }}</span>
                  }
                  @case ('datetime') {
                    <span class="nowrap">{{ asString(col.value(row)) | appDate: 'datetime' }}</span>
                  }
                  @case ('badge') {
                    <app-status-badge [status]="asString(col.value(row))"></app-status-badge>
                  }
                  @case ('link') {
                    @if (rowLink) {
                      <a class="id-link" [routerLink]="rowLink(row)">{{ col.value(row) }}</a>
                    } @else {
                      <span class="mono">{{ col.value(row) }}</span>
                    }
                  }
                  @case ('number') {
                    <span class="num">{{ col.value(row) }}</span>
                  }
                  @default {
                    <span>{{ col.value(row) }}</span>
                  }
                }
                @if (col.sub) {
                  <div class="sub">{{ col.sub(row) }}</div>
                }
              </td>
            </ng-container>
          }

          <ng-container matColumnDef="__actions">
            <th mat-header-cell *matHeaderCellDef class="actions-cell"></th>
            <td mat-cell *matCellDef="let row" class="actions-cell">
              @if (actions.includes('view')) {
                <button mat-icon-button matTooltip="View details" (click)="view.emit(row); $event.stopPropagation()">
                  <mat-icon>visibility</mat-icon>
                </button>
              }
              @if (actions.includes('edit') || actions.includes('delete')) {
                <button mat-icon-button [matMenuTriggerFor]="menu" aria-label="More actions" (click)="$event.stopPropagation()">
                  <mat-icon>more_vert</mat-icon>
                </button>
                <mat-menu #menu="matMenu" xPosition="before">
                  @if (actions.includes('edit') && (!canModify || canModify(row))) {
                    <button mat-menu-item (click)="edit.emit(row)"><mat-icon>edit</mat-icon> Edit</button>
                  }
                  @if (actions.includes('delete') && (!canModify || canModify(row))) {
                    <button mat-menu-item class="danger-item" (click)="delete.emit(row)"><mat-icon>delete_outline</mat-icon> Delete</button>
                  }
                  @if (canModify && !canModify(row)) {
                    <button mat-menu-item disabled><mat-icon>lock</mat-icon> Generated from source</button>
                  }
                </mat-menu>
              }
            </td>
          </ng-container>

          <tr mat-header-row *matHeaderRowDef="displayedColumns; sticky: true"></tr>
          <tr mat-row *matRowDef="let row; columns: displayedColumns" [class.clickable]="actions.includes('view')" (click)="actions.includes('view') && view.emit(row)"></tr>
        </table>
      </div>

      @if (!loading && !data.length) {
        <app-empty-state [icon]="emptyIcon" [title]="emptyTitle" [message]="emptyMessage">
          <ng-content select="[empty-actions]"></ng-content>
        </app-empty-state>
      }

      <div class="table-footer" [class.hidden]="!data.length">
        <span class="count">{{ data.length }} record{{ data.length === 1 ? '' : 's' }}</span>
        <mat-paginator [pageSize]="pageSize" [pageSizeOptions]="[10, 25, 50, 100]" showFirstLastButtons></mat-paginator>
      </div>
    </div>
  `,
  styles: [
    `
      .table-wrap {
        position: relative;
      }
      .scroll {
        overflow-x: auto;
      }
      table {
        width: 100%;
        background: transparent;
      }
      th.mat-mdc-header-cell {
        font-weight: 600;
        font-size: 0.76rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--text-muted);
        background: var(--surface-2);
        white-space: nowrap;
      }
      td.mat-mdc-cell {
        font-size: 0.88rem;
        color: var(--text);
        padding-top: 8px;
        padding-bottom: 8px;
      }
      tr.clickable {
        cursor: pointer;
      }
      tr.mat-mdc-row:hover td {
        background: var(--hover);
      }
      .align-end {
        text-align: right;
      }
      th.align-end ::ng-deep .mat-sort-header-container {
        justify-content: flex-end;
      }
      .align-center {
        text-align: center;
      }
      .num {
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        font-weight: 600;
      }
      .nowrap {
        white-space: nowrap;
      }
      .sub {
        color: var(--text-muted);
        font-size: 0.76rem;
        margin-top: 2px;
      }
      .id-link {
        color: var(--secondary);
        font-family: var(--font-mono);
        font-size: 0.8rem;
        text-decoration: none;
        white-space: nowrap;
      }
      .id-link:hover {
        text-decoration: underline;
      }
      .mono {
        font-family: var(--font-mono);
        font-size: 0.8rem;
      }
      .actions-cell {
        width: 96px;
        text-align: right;
        white-space: nowrap;
      }
      .table-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-left: 16px;
        border-top: 1px solid var(--border);
        flex-wrap: wrap;
      }
      .table-footer.hidden {
        display: none;
      }
      .count {
        color: var(--text-muted);
        font-size: 0.82rem;
      }
      mat-paginator {
        background: transparent;
      }
      .danger-item {
        color: var(--danger);
      }
      .danger-item mat-icon {
        color: var(--danger);
      }
      @media (max-width: 700px) {
        .hide-mobile {
          display: none;
        }
      }
    `,
  ],
})
export class DataTableComponent<T> implements OnChanges, AfterViewInit {
  @Input({ required: true }) data: T[] = [];
  @Input({ required: true }) columns: TableColumn<T>[] = [];
  @Input() actions: RowAction[] = ['view', 'edit', 'delete'];
  /** When provided, edit/delete only show for rows where it returns true. */
  @Input() canModify?: (row: T) => boolean;
  @Input() rowLink?: (row: T) => string | (string | number)[];
  @Input() loading = false;
  @Input() pageSize = 10;
  @Input() sortKey = 'date';
  @Input() sortDirection: 'asc' | 'desc' = 'desc';
  @Input() emptyIcon = 'inbox';
  @Input() emptyTitle = 'No records found';
  @Input() emptyMessage = 'Try adjusting your filters, or add a new record.';

  @Output() view = new EventEmitter<T>();
  @Output() edit = new EventEmitter<T>();
  @Output() delete = new EventEmitter<T>();
  @Output() sortChange = new EventEmitter<Sort>();

  @ViewChild(MatSort) sort!: MatSort;
  @ViewChild(MatPaginator) paginator!: MatPaginator;

  readonly dataSource = new MatTableDataSource<T>([]);
  displayedColumns: string[] = [];

  ngOnChanges(): void {
    this.displayedColumns = [...this.columns.map((c) => c.key), ...(this.actions.length ? ['__actions'] : [])];
    this.dataSource.sortingDataAccessor = (row, key) => {
      const col = this.columns.find((c) => c.key === key);
      const v = col ? col.value(row) : '';
      return typeof v === 'number' ? v : (v ?? '').toString().toLowerCase();
    };
    this.dataSource.data = this.data;
  }

  ngAfterViewInit(): void {
    this.dataSource.sort = this.sort;
    this.dataSource.paginator = this.paginator;
  }

  cellAlign(col: TableColumn<T>): string {
    const align = col.align ?? (col.type === 'money' || col.type === 'number' ? 'end' : 'start');
    return `align-${align}`;
  }

  asNumber(v: string | number | null | undefined): number {
    return typeof v === 'number' ? v : Number(v ?? 0);
  }

  asString(v: string | number | null | undefined): string {
    return v === null || v === undefined ? '' : String(v);
  }
}
