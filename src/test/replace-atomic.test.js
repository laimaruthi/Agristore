/**
 * replaceAll must be all-or-nothing.
 *
 * Every save in this app — customer, item, invoice, purchase — ends in
 * replaceAll. It used to be two separate IPC calls:
 *
 *     await api.clear(table);     // a bare DELETE FROM; commits on its own
 *     await api.putAll(table, rows);
 *
 * clear() committed immediately, and putAll() rolled back only its own
 * inserts. Anything failing between them — a record SQLite cannot bind, a
 * full disk, the app being closed — left the table EMPTY and committed.
 *
 * These cover the renderer's choice of channel. The transaction itself is
 * better-sqlite3's, in electron/database.cjs.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

// ── the renderer picks the safe channel ─────────────────────────────────────
describe('renderer replaceAll', () => {
  /** A minimal stand-in for the SQLiteAdapter's `api` (the preload bridge). */
  const makeApi = (over = {}) => ({
    // init() probes this before the store is considered usable.
    getAll: vi.fn(async () => ({ success: true, data: [] })),
    clear: vi.fn(async () => ({ success: true })),
    putAll: vi.fn(async () => ({ success: true })),
    ...over,
  });

  /**
   * Builds the real SQLiteStore through getDatabase(), by presenting the
   * preload bridge it looks for. Going through the real entry point means
   * this also covers the wiring, not just the method — and nothing has to be
   * exported from the module purely for the test.
   */
  async function adapterWith(api) {
    window.electronAPI = { isElectron: true, useSQLite: true, db: api };
    vi.resetModules();
    const { getDatabase } = await import('../services/localDatabase.js');
    const db = await getDatabase();
    expect(db.api, 'did not get the SQLite store — check the stub').toBe(api);
    return db;
  }

  beforeEach(() => { vi.restoreAllMocks(); vi.resetModules(); delete window.electronAPI; });

  it('uses the single transactional call when the preload offers it', async () => {
    const api = makeApi({ replaceAll: vi.fn(async () => ({ success: true })) });
    const a = await adapterWith(api);
    await a.replaceAll('customers', [{ id: 1 }]);

    expect(api.replaceAll).toHaveBeenCalledWith('customers', [{ id: 1 }]);
    // The unsafe pair must not be used when the safe channel exists.
    expect(api.clear).not.toHaveBeenCalled();
    expect(api.putAll).not.toHaveBeenCalled();
  });

  it('reports failure instead of silently claiming success', async () => {
    const api = makeApi({ replaceAll: vi.fn(async () => ({ success: false, error: 'disk full' })) });
    const a = await adapterWith(api);
    await expect(a.replaceAll('customers', [{ id: 1 }])).rejects.toThrow('disk full');
  });

  it('treats a missing/!success response as a failure, not a success', async () => {
    const api = makeApi({ replaceAll: vi.fn(async () => undefined) });
    const a = await adapterWith(api);
    await expect(a.replaceAll('customers', [{ id: 1 }])).rejects.toThrow();
  });

  it('only falls back to clear + putAll when there is no safe channel', async () => {
    const api = makeApi();                       // no replaceAll on the bridge
    const a = await adapterWith(api);
    await a.replaceAll('customers', [{ id: 1 }]);
    expect(api.clear).toHaveBeenCalledTimes(1);
    expect(api.putAll).toHaveBeenCalledTimes(1);
  });
});

// ── the main-process side is one transaction ────────────────────────────────
describe('main-process replaceAll', () => {
  const db = () => read('electron/database.cjs');

  it('wraps the delete and the inserts in a single transaction', () => {
    const src = db();
    const fn = src.slice(src.indexOf('function replaceAll('), src.indexOf('function clear('));
    expect(fn).toMatch(/db\.transaction\(/);
    // The DELETE must be INSIDE the transaction callback, not before it.
    const txnStart = fn.indexOf('db.transaction(');
    expect(fn.indexOf('DELETE FROM'), 'DELETE runs outside the transaction').toBeGreaterThan(txnStart);
  });

  it('rethrows so a failed write is never reported as done', () => {
    const src = db();
    const fn = src.slice(src.indexOf('function replaceAll('), src.indexOf('function clear('));
    expect(fn).toMatch(/throw error/);
    // A swallowed error here would commit an empty table and report success —
    // exactly the defeat-the-transaction bug importAllData still has.
    expect(fn).not.toMatch(/catch[^}]*\{\s*\}/);
  });

  it('validates the table name before interpolating it into SQL', () => {
    const src = db();
    const fn = src.slice(src.indexOf('function replaceAll('), src.indexOf('function clear('));
    expect(fn, 'table name is interpolated without ASSERT_TABLE').toMatch(/ASSERT_TABLE\(tableName\)/);
  });

  it('is exported and wired through main and preload', () => {
    expect(db()).toMatch(/^\s*replaceAll,$/m);
    expect(read('electron/main.cjs')).toMatch(/ipcMain\.handle\('db-replace-all'/);
    expect(read('electron/preload.cjs')).toMatch(/replaceAll: \(tableName, dataArray\) => ipcRenderer\.invoke\('db-replace-all'/);
  });
});

// ── What the crash-recovery snapshot covers ─────────────────────────────────
describe('crash-recovery snapshot', () => {
  const src = () => read('src/services/crashRecovery.js');

  it('captures the store details, not just the ledger', () => {
    // It used to back up a table called `settings` — which is empty — and
    // miss `store_settings`, where the store name, GSTIN and licence numbers
    // live. Those print on every invoice, so a recovery without them restores
    // the data but leaves the documents wrong.
    expect(src()).toMatch(/store_settings: await localDb\.getAll\('store_settings'\)/);
  });

  it('restores them again', () => {
    expect(src()).toMatch(/replaceAll\('store_settings', backup\.data\.store_settings\)/);
  });

  it('skips the field on older snapshots rather than wiping live settings', () => {
    // Snapshots taken before this existed have no store_settings key; writing
    // an absent value would clear the store's details.
    expect(src()).toMatch(/backup\.data\.store_settings\?\.length > 0/);
  });

  it('uses the atomic swap everywhere, never clear-then-putAll', () => {
    const s = src();
    expect(s).not.toMatch(/await localDb\.clear\(/);
    expect(s.match(/await localDb\.replaceAll\(/g)?.length || 0).toBeGreaterThanOrEqual(6);
  });
});

describe('import-from-file', () => {
  const src = () => read('src/services/crashRecovery.js');

  it('writes purchases to the purchases table', () => {
    // It passed 'putAll' as the table name: the import cleared every purchase
    // and wrote them to a table that does not exist. Silent, total loss of
    // purchase history on what the user thinks is a restore.
    expect(src()).not.toMatch(/putAll\('putAll'/);
    expect(src()).not.toMatch(/replaceAll\('putAll'/);
  });

  it('names each table once, so the mistake cannot recur', () => {
    const s = src();
    expect(s).toMatch(/for \(const table of \['items', 'customers', 'invoices', 'purchases', 'settings', 'store_settings'\]\)/);
    expect(s).toMatch(/await localDb\.replaceAll\(table, rows\)/);
  });
});
