// ── Pages Index ───────────────────────────────────────────────────────────────
// Export all page components

// Re-export shared utilities
export { AppContext, useAppContext } from './shared';

// ── Page Components ───────────────────────────────────────────────────────────
export { Dashboard } from './Dashboard';
export { CustomersPage } from './CustomersPage';
export { ItemsPage, BLANK_ITEM } from './ItemsPage';
export { default as LoginPage } from './LoginPage';
export { default as Sidebar } from './Sidebar';
export { default as UsersPage } from './UsersPage';
// Permission helpers now live in utils/permissions.js. `hasPermission` is gone:
// it was never called and its ROLES lookup under-privileged the `admin` role.
export { ROLES, isManager, can, canViewPage, PAGE_PERMISSION } from '../utils/permissions';
export { default as InvoicesPage } from './InvoicesPage';
export { default as PurchasesPage } from './PurchasesPage';
export { default as StoreSettingsPage } from './StoreSettingsPage';

