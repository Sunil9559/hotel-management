import { Routes } from '@angular/router';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';

const titled = (t: string) => `${t} · Hotel Finance Portal`;

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    title: titled('Dashboard'),
    loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },

  // Investments
  {
    path: 'investments',
    title: titled('Investments'),
    loadComponent: () => import('./features/investments/investment-list.component').then((m) => m.InvestmentListComponent),
  },
  {
    path: 'investments/new',
    title: titled('New Investment'),
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/investments/investment-form.component').then((m) => m.InvestmentFormComponent),
  },
  {
    path: 'investments/:id/edit',
    title: titled('Edit Investment'),
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/investments/investment-form.component').then((m) => m.InvestmentFormComponent),
  },
  {
    path: 'investments/:id',
    title: titled('Investment Details'),
    loadComponent: () => import('./features/investments/investment-detail.component').then((m) => m.InvestmentDetailComponent),
  },

  // Orders
  {
    path: 'orders',
    title: titled('Orders'),
    loadComponent: () => import('./features/orders/order-list.component').then((m) => m.OrderListComponent),
  },
  {
    path: 'orders/new',
    title: titled('New Order'),
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/orders/order-form.component').then((m) => m.OrderFormComponent),
  },
  {
    path: 'orders/:id/edit',
    title: titled('Edit Order'),
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/orders/order-form.component').then((m) => m.OrderFormComponent),
  },
  {
    path: 'orders/:id',
    title: titled('Order Details'),
    loadComponent: () => import('./features/orders/order-detail.component').then((m) => m.OrderDetailComponent),
  },

  // Sales
  {
    path: 'sales',
    title: titled('Sales Overview'),
    loadComponent: () => import('./features/sales/sales-overview.component').then((m) => m.SalesOverviewComponent),
  },

  // Food purchases
  {
    path: 'purchases',
    title: titled('Food Purchases'),
    loadComponent: () => import('./features/purchases/purchase-list.component').then((m) => m.PurchaseListComponent),
  },
  {
    path: 'purchases/new',
    title: titled('New Purchase'),
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/purchases/purchase-form.component').then((m) => m.PurchaseFormComponent),
  },
  {
    path: 'purchases/:id/edit',
    title: titled('Edit Purchase'),
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/purchases/purchase-form.component').then((m) => m.PurchaseFormComponent),
  },
  {
    path: 'purchases/:id',
    title: titled('Purchase Details'),
    loadComponent: () => import('./features/purchases/purchase-detail.component').then((m) => m.PurchaseDetailComponent),
  },

  // Other expenses
  {
    path: 'expenses',
    title: titled('Other Expenses'),
    loadComponent: () => import('./features/expenses/expense-list.component').then((m) => m.ExpenseListComponent),
  },
  {
    path: 'expenses/new',
    title: titled('New Expense'),
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/expenses/expense-form.component').then((m) => m.ExpenseFormComponent),
  },
  {
    path: 'expenses/:id/edit',
    title: titled('Edit Expense'),
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/expenses/expense-form.component').then((m) => m.ExpenseFormComponent),
  },
  {
    path: 'expenses/:id',
    title: titled('Expense Details'),
    loadComponent: () => import('./features/expenses/expense-detail.component').then((m) => m.ExpenseDetailComponent),
  },

  // Transactions
  {
    path: 'transactions',
    title: titled('Transactions'),
    loadComponent: () => import('./features/transactions/transaction-list.component').then((m) => m.TransactionListComponent),
  },

  // Reports
  {
    path: 'reports',
    title: titled('Reports'),
    loadComponent: () => import('./features/reports/reports.component').then((m) => m.ReportsComponent),
  },
  {
    path: 'reports/profit-loss',
    title: titled('Profit & Loss'),
    loadComponent: () => import('./features/reports/profit-loss.component').then((m) => m.ProfitLossComponent),
  },

  // Settings
  {
    path: 'settings',
    title: titled('Settings'),
    loadComponent: () => import('./features/settings/settings.component').then((m) => m.SettingsComponent),
  },
  {
    path: 'settings/backup',
    title: titled('Backup & Restore'),
    loadComponent: () => import('./features/settings/backup.component').then((m) => m.BackupComponent),
  },

  { path: '**', redirectTo: 'dashboard' },
];
