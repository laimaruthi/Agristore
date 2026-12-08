// ── Permissions ───────────────────────────────────────────────────────────────
// The single source of truth for what a role may do.
//
// Previously this was spread across six hand-copied `isManager` helpers plus a
// `hasPermission()` in UsersPage that nothing ever called — so the ROLES table
// documented a model the app didn't apply. Everything now routes through
// `can()`, and the ROLES table is the thing that decides.

export const ROLES = {
  manager: {
    label: "Manager",
    color: "purple",
    description: "Full access to all features",
    permissions: [
      "dashboard", "customers", "items", "invoices",
      "purchases", "other_expenses", "reports", "gst_returns", "users", "settings",
      "delete_items", "delete_customers", "delete_invoices",
      "edit_invoices", "edit_price",
      "view_financials",
    ],
  },
  staff: {
    label: "Staff",
    color: "emerald",
    description: "Limited access — sales, no deletions, no price changes",
    // Staff raise invoices and manage customers/items day to day. What they
    // cannot do is alter history after the fact: editing a saved invoice
    // changes recorded amounts exactly as deleting one does, so both sit with
    // managers, as do price changes.
    permissions: ["dashboard", "customers", "items", "invoices"],
  },
};

/**
 * `admin` is a legacy alias for `manager` and is NOT a key in ROLES. Looking it
 * up directly would fall through to the staff row and under-privilege an admin,
 * which is exactly the trap the old hasPermission() contained.
 */
export const isManager = (user) => user?.role === "manager" || user?.role === "admin";

/** Any unknown or missing role (e.g. legacy "salesperson") is treated as staff. */
export const roleOf = (user) => (isManager(user) ? ROLES.manager : ROLES[user?.role] || ROLES.staff);

export const can = (user, permission) => {
  if (!user) return false;
  return roleOf(user).permissions.includes(permission);
};

/** Page id → the permission that page requires. */
export const PAGE_PERMISSION = {
  dashboard: "dashboard",
  customers: "customers",
  items: "items",
  invoices: "invoices",
  purchases: "purchases",
  otherExpenses: "other_expenses",
  reports: "reports",
  gstReturns: "gst_returns",
  users: "users",
  settings: "settings",
};

/**
 * Whether a user may open a page. Pages with no entry are open by default so a
 * new route can't become silently unreachable; anything restricted must be
 * listed in PAGE_PERMISSION above.
 */
export const canViewPage = (user, page) => {
  const required = PAGE_PERMISSION[page];
  return required ? can(user, required) : true;
};
