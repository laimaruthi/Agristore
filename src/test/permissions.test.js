// ── Unit tests for the role model (utils/permissions.js) ────────────────────
// This layer decides who can delete a customer, rewrite an invoice, change a
// price, open Store Settings, or see the shop's revenue. None of it was
// covered before, and it is young code — these tests exist so a future edit
// can't quietly widen access.

import { describe, it, expect } from 'vitest';
import {
  ROLES, isManager, roleOf, can, canViewPage, PAGE_PERMISSION,
} from '../utils/permissions';

const manager = { name: 'M', role: 'manager' };
const admin = { name: 'A', role: 'admin' };
const staff = { name: 'S', role: 'staff' };
const legacy = { name: 'L', role: 'salesperson' }; // a role that predates ROLES
const blank = { name: 'B' };                        // no role at all

describe('isManager', () => {
  it('accepts manager and the legacy admin alias', () => {
    expect(isManager(manager)).toBe(true);
    expect(isManager(admin)).toBe(true);
  });
  it('rejects everything else, including no user', () => {
    for (const u of [staff, legacy, blank, null, undefined, {}]) {
      expect(isManager(u)).toBe(false);
    }
  });
});

describe('roleOf', () => {
  it('maps admin to the manager row — it is not a key in ROLES', () => {
    // The old hasPermission() did ROLES[user.role] and fell through to staff,
    // silently under-privileging every admin. Guard against that returning.
    expect(ROLES.admin).toBeUndefined();
    expect(roleOf(admin)).toBe(ROLES.manager);
  });
  it('treats unknown and missing roles as staff', () => {
    expect(roleOf(legacy)).toBe(ROLES.staff);
    expect(roleOf(blank)).toBe(ROLES.staff);
  });
});

describe('can', () => {
  it('grants a manager everything in the table', () => {
    for (const p of ROLES.manager.permissions) expect(can(manager, p)).toBe(true);
    for (const p of ROLES.manager.permissions) expect(can(admin, p)).toBe(true);
  });

  it('gives staff the four operational areas', () => {
    for (const p of ['dashboard', 'customers', 'items', 'invoices']) {
      expect(can(staff, p)).toBe(true);
    }
  });

  it('withholds every destructive or financial permission from staff', () => {
    const restricted = [
      'purchases', 'other_expenses', 'reports', 'users', 'settings',
      'delete_items', 'delete_customers', 'delete_invoices',
      'edit_invoices', 'edit_price', 'view_financials',
    ];
    for (const p of restricted) {
      expect(can(staff, p), `staff should NOT have ${p}`).toBe(false);
      expect(can(legacy, p), `legacy role should NOT have ${p}`).toBe(false);
    }
  });

  it('denies a signed-out user outright', () => {
    expect(can(null, 'dashboard')).toBe(false);
    expect(can(undefined, 'invoices')).toBe(false);
  });

  it('denies an unknown permission rather than defaulting open', () => {
    expect(can(manager, 'launch_missiles')).toBe(false);
    expect(can(staff, 'launch_missiles')).toBe(false);
  });
});

describe('canViewPage', () => {
  it('lets a manager open every routed page', () => {
    for (const page of Object.keys(PAGE_PERMISSION)) {
      expect(canViewPage(manager, page), page).toBe(true);
    }
  });

  it('limits staff to the four pages the sidebar shows them', () => {
    const allowed = ['dashboard', 'customers', 'items', 'invoices'];
    const denied = ['purchases', 'otherExpenses', 'reports', 'users', 'settings'];
    for (const p of allowed) expect(canViewPage(staff, p), p).toBe(true);
    for (const p of denied) expect(canViewPage(staff, p), p).toBe(false);
  });

  it('is open for an unrouted page id, so a new route is never silently dead', () => {
    expect(canViewPage(staff, 'some-future-page')).toBe(true);
  });

  it('maps every page id to a permission the manager role actually holds', () => {
    // Catches a typo'd permission string, which would lock managers out.
    for (const [page, perm] of Object.entries(PAGE_PERMISSION)) {
      expect(ROLES.manager.permissions, `${page} → ${perm}`).toContain(perm);
    }
  });
});

describe('ROLES table', () => {
  it('gives staff a strict subset of manager permissions', () => {
    for (const p of ROLES.staff.permissions) {
      expect(ROLES.manager.permissions).toContain(p);
    }
    expect(ROLES.staff.permissions.length).toBeLessThan(ROLES.manager.permissions.length);
  });

  it('has no duplicate permissions', () => {
    for (const role of Object.values(ROLES)) {
      expect(new Set(role.permissions).size).toBe(role.permissions.length);
    }
  });
});
