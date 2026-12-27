import { Component, Input } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';

/** Plain-language definitions of every financial figure in the app. */
@Component({
  selector: 'app-financial-definitions',
  standalone: true,
  imports: [MatExpansionModule, MatIconModule],
  template: `
    <mat-expansion-panel class="defs" [expanded]="expanded">
      <mat-expansion-panel-header>
        <mat-panel-title><mat-icon>menu_book</mat-icon>&nbsp; How these figures are calculated</mat-panel-title>
      </mat-expansion-panel-header>
      <dl>
        <div><dt>Total Investment</dt><dd>Capital contributed to the business (initial + additional). It is <b>not</b> revenue and <b>not</b> an operating expense, so it never changes profit.</dd></div>
        <div><dt>Revenue</dt><dd>Income recognized from <b>Completed</b> orders (per the rule in Settings), minus refunds on those orders. Pending and cancelled orders are not revenue.</dd></div>
        <div><dt>Food Expenses</dt><dd>All active kitchen raw-material purchases.</dd></div>
        <div><dt>Other Expenses</dt><dd>All active operational expenses (rent, salaries, utilities…). Food purchases are never counted here, so nothing is counted twice.</dd></div>
        <div><dt>Operating Expenses</dt><dd>Food Expenses + Other Expenses.</dd></div>
        <div><dt>Net Operating Profit</dt><dd>Revenue − Operating Expenses.</dd></div>
        <div><dt>Profit Margin</dt><dd>Net Operating Profit ÷ Revenue × 100. Shown as “—” when there is no revenue.</dd></div>
        <div><dt>Cash Collected</dt><dd>Money actually received from customers minus refunds paid. It differs from revenue when orders are unpaid or partially paid.</dd></div>
        <div><dt>Cash Flow</dt><dd>Actual cash received (customer payments, other income) minus actual cash paid (investments, purchases, expenses, refunds, other payments). Investment is counted as cash out because it leaves the owner's pocket. Unpaid bills are excluded until paid.</dd></div>
        <div><dt>Net Cash Position</dt><dd>Opening cash balance (Settings) + cumulative cash flow.</dd></div>
        <div><dt>Investment Recovered</dt><dd>All cash flow except investments (sales collected − refunds − purchases and expenses paid ± other income/payments), as a share of the total invested. Remaining = Investment − Recovered.</dd></div>
        <div><dt>Receivables / Payables</dt><dd>Unpaid balances on completed orders / unpaid balances on purchases and expenses.</dd></div>
      </dl>
    </mat-expansion-panel>
  `,
  styles: [
    `
      .defs {
        border-radius: var(--radius-lg) !important;
        box-shadow: var(--shadow-sm) !important;
        border: 1px solid var(--border);
      }
      mat-panel-title {
        display: flex;
        align-items: center;
        font-weight: 600;
      }
      dl {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
        gap: 14px 24px;
        margin: 0;
      }
      dt {
        font-weight: 700;
        color: var(--text);
        font-size: 0.88rem;
      }
      dd {
        margin: 4px 0 0;
        color: var(--text-muted);
        font-size: 0.84rem;
        line-height: 1.5;
      }
    `,
  ],
})
export class FinancialDefinitionsComponent {
  @Input() expanded = false;
}
