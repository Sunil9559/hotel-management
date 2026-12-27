export interface NavItem {
  label: string;
  icon: string;
  route: string;
  exact?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', icon: 'space_dashboard', route: '/dashboard' },
  { label: 'Investments', icon: 'account_balance', route: '/investments' },
  { label: 'Orders', icon: 'receipt_long', route: '/orders' },
  { label: 'Sales', icon: 'point_of_sale', route: '/sales' },
  { label: 'Food Purchases', icon: 'shopping_basket', route: '/purchases' },
  { label: 'Other Expenses', icon: 'payments', route: '/expenses' },
  { label: 'Transactions', icon: 'swap_horiz', route: '/transactions' },
  { label: 'Reports', icon: 'assessment', route: '/reports' },
  { label: 'Settings', icon: 'settings', route: '/settings' },
];
