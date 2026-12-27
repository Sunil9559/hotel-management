# Hotel Management & Financial Tracking Portal

Angular 17 application for tracking a hotel's investments, orders, sales, food purchases, operating expenses, cash flow and reports. It runs entirely in the browser. Data is stored in **IndexedDB** (via Dexie) — there is no backend yet.

## Quick start

```bash
npm install
npm start                 # http://localhost:4200
npm run build             # production build → dist/hotel-management
npm run test:ci           # unit + functional tests in headless Chrome
```

To explore with sample data, open **Settings → Data backup & restore → Load demo data**. Demo records can later be removed without touching real records.

## Important: where data lives

- All data is stored in **this browser on this device** (IndexedDB). It is **not** synchronized across devices or browsers.
- Clearing browser data, or using private browsing, erases it.
- Browser storage is not a server-grade or centralized backup. Use **Download full backup (JSON)** regularly. The same page restores backups (replace or merge). Every file is validated before anything is written.

## Tech stack

Angular 17 (standalone components, signals, reactive forms), Angular Material 17, Dexie 4 (IndexedDB), Chart.js 4, jsPDF + jspdf-autotable, ExcelJS. Fonts and icons come from Google Fonts (Inter, Material Icons).

## Architecture

```
src/app/
├── core/
│   ├── models/          Entity interfaces (Investment, Order, Purchase, Expense, FinancialTransaction, AppSettings…)
│   ├── database/        Dexie schema (app-database.ts), DatabaseService, IndexedDB repository implementations
│   ├── repositories/    Abstract repository contracts (the app depends only on these)
│   ├── services/        FinancialCalculationService, FinanceStore (signals), OrderService, ReportService,
│   │                    ExportService (PDF/Excel), BackupService, DemoDataService, ledger rules, notifications
│   ├── guards/          Unsaved-changes guard
│   └── interceptors/    Global error handler (HTTP interceptors go here when an API is added)
├── shared/              Reusable components (data table, filters, stat card, chart, period selector…), pipes, utilities
├── layout/              Sidebar, top bar, navigation
└── features/            dashboard, investments, orders, sales, purchases, expenses, transactions, reports, settings
```

**Data flow:** a component calls a repository, or a domain service for orders. The repository writes to IndexedDB inside a transaction and notifies `DataChangeService`. `FinanceStore` then reloads the affected collections into signals, and every `computed()` card, chart, list and report re-renders. Financial totals are never stored; they are always derived from source records.

**Swapping storage for a REST API / SQL Server:** implement the abstract classes in `core/repositories/repositories.ts` with `HttpClient`, then replace `provideDexieRepositories()` in `app.config.ts`. Components and business logic don't change.

## Database (IndexedDB, schema v2)

| Table | Key / indexes | Notes |
|---|---|---|
| investments | id, date, type, investorName, status | |
| orders | id, date, status, paymentStatus | Header; totals stored as an invoice snapshot |
| orderItems | id, orderId | Lines, linked by `orderId` |
| purchases | id, date, category, supplierName, productName, paymentStatus, status | |
| expenses | id, date, category, paymentStatus, status | |
| transactions | id, date, type, sourceType, sourceId, paymentMethod | Ledger; generated lines link to their source record. Investments are debits (cash out) |
| categories | id, kind, name, [kind+name] | food / expense / product lookups |
| suppliers | id, &name | Learned automatically from purchases |
| settings | id | Single row `app` |

Every entity has `id`, `createdAt` and `updatedAt`. Money is stored as **integer paise** to avoid floating-point errors. Business dates are `YYYY-MM-DD` strings with inclusive range boundaries. Schema migrations are documented in `core/database/app-database.ts`. Migration v2 turned existing investment ledger lines from cash in to cash out; backups from v1 are corrected on restore, because restore rebuilds the ledger.

## Financial rules

All formulas live in `FinancialCalculationService`:

| Figure | Definition |
|---|---|
| Total Investment | Σ active investments. Capital: never revenue, never an expense |
| Total Revenue | Σ **Completed** orders − refunds on those orders. Configurable: "completed" or "completed and fully paid" |
| Food Expenses | Σ active food purchases |
| Other Expenses | Σ active operational expenses |
| Operating Expenses | Food + Other |
| Net Operating Profit | Revenue − Operating Expenses |
| Profit Margin | Profit ÷ Revenue × 100 ("—" when revenue is 0) |
| Cash Collected | Customer payments − refunds (differs from revenue for unpaid / partial orders) |
| Cash Flow | Settled ledger credits − settled ledger debits. **Investment is cash out** (owner's point of view: the money leaves the owner's pocket) |
| Net Cash Position | Opening balance (Settings) + cumulative cash flow |
| Investment Recovered | Cumulative cash flow excluding investments (sales collected − refunds − purchases and expenses paid ± other income/payments). Shown on the dashboard as a share of the total invested, with the amount still to recover |

Cancelled orders and **Void** records never count toward totals. Ledger lines are regenerated from their source record in the same database transaction on every save, so nothing is ever double-counted. *Settings → Backup → Rebuild ledger* regenerates the whole ledger.

Verification scenario from the specification (covered by a unit test and a functional test): investment ₹1,20,000; revenue ₹50,000; food ₹15,000; other ₹5,000 → operating expenses ₹20,000, profit ₹30,000, margin 60%. In cash terms: net cash flow −₹90,000, investment recovered ₹30,000 (25%), ₹90,000 still to recover.

## Tests

- `financial-calculation.service.spec.ts`: spec scenario, revenue recognition, refunds, order totals, rounding, margins, period and week/month/year bucketing, edits to historical records
- `date.utils.spec.ts`, `money.utils.spec.ts`, `ledger-rules.spec.ts`, `backup-validator.spec.ts`
- `dexie-repositories.spec.ts`: functional tests against a real IndexedDB, covering CRUD and ledger sync, order items, validation, supplier learning, backup → clear → restore, and demo data load/remove
