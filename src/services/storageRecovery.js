// ── Records stranded in browser storage ──────────────────────────────────────
// v1.6.2 stopped the app opening on a substitute store when SQLite FAILS. This
// covers the other half of the same bug, which that fix cannot see: SQLite
// opens perfectly well, and is empty, while the shop's real records sit in the
// IndexedDB store a previous silent fallback wrote them to.
//
// From the app's point of view nothing is wrong — the database opened. From
// the counter, the entire shop is missing. This was not hypothetical either:
// one machine was in exactly that state, with 322 customers, 131 items and 213
// invoices in IndexedDB and six test rows in SQLite.
//
// The import is deliberately ADDITIVE. It only inserts records whose ids are
// not already in SQLite, and writes each table as its existing rows plus the
// new ones. Nothing is overwritten and nothing is deleted, so running it can
// never be the thing that loses data — which matters, because the person
// clicking it has just been told their records are missing and is in no
// position to weigh a merge strategy.

import { IndexedDBStore, SQLiteStore } from './localDatabase.js';

// The tables worth recovering. `settings` and `sync_queue` are deliberately
// absent: the first is superseded by store_settings and the second is a
// transient outbox, so importing either would resurrect stale state.
export const RECOVERABLE_TABLES = [
  'users', 'customers', 'items', 'invoices', 'purchases',
  'companies', 'categories', 'purchase_items', 'purchase_categories',
  'activity', 'store_settings', 'batches',
];

// Tables whose emptiness actually means "this shop has no records". A fresh
// install has none of these either, which is why the prompt also requires
// IndexedDB to hold something.
const SHOP_TABLES = ['customers', 'items', 'invoices', 'purchases'];

const countOf = (rows) => (Array.isArray(rows) ? rows.length : rows ? 1 : 0);

/** Read a table without making that store the active one. Never throws. */
async function safeGetAll(store, table) {
  try {
    const rows = await store.getAll(table);
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

/**
 * Is there a shop in IndexedDB that SQLite does not have?
 *
 * @returns {Promise<null | {tables: Array<{table:string, missing:number, inSqlite:number, inIdb:number}>, totalMissing: number, summary: object}>}
 *   null when there is nothing to offer — which is the overwhelmingly common
 *   case and must stay cheap and silent.
 */
export async function findStrandedRecords() {
  if (typeof indexedDB === 'undefined') return null;
  if (typeof window === 'undefined' || window.electronAPI?.isElectron !== true) return null;

  let sqlite;
  try {
    sqlite = new SQLiteStore();
    await sqlite.init();
  } catch {
    // SQLite is unavailable; that is the other failure, already handled by the
    // storage screen. Saying anything here would be a second, confusing voice.
    return null;
  }

  // A shop that genuinely has records in SQLite is NOT the case this is for,
  // and this gate is the whole difference between a useful prompt and a
  // nuisance. Caught in live testing: on a machine whose shop had already
  // been moved into SQLite, the two stores still differed in incidental rows
  // — a stale user id, a few hundred activity entries — and prompting on
  // "any record SQLite lacks" offered to re-import a shop that was already
  // there. Importing into a live shop is a merge, and a merge is not
  // something to propose to somebody at startup.
  let sqliteShopRows = 0;
  for (const table of SHOP_TABLES) {
    sqliteShopRows += countOf(await safeGetAll(sqlite, table));
  }
  if (sqliteShopRows > 0) return null;

  let idb;
  try {
    idb = new IndexedDBStore();
    await idb.init();
  } catch {
    return null;       // no browser store at all: nothing stranded
  }

  const tables = [];
  let totalMissing = 0;
  for (const table of RECOVERABLE_TABLES) {
    const inSqliteRows = await safeGetAll(sqlite, table);
    const inIdbRows = await safeGetAll(idb, table);
    const have = new Set(inSqliteRows.map((r) => String(r?.id)));
    const missing = inIdbRows.filter((r) => r?.id != null && !have.has(String(r.id))).length;
    if (missing > 0) {
      tables.push({ table, missing, inSqlite: inSqliteRows.length, inIdb: inIdbRows.length });
      totalMissing += missing;
    }
  }

  // And there must be a SHOP in the old store, not just leftovers. An empty
  // SQLite beside an IndexedDB holding nothing but activity rows is a fresh
  // install with some logging, not a shop waiting to be rescued.
  const strandedShopRows = tables
    .filter((t) => SHOP_TABLES.includes(t.table))
    .reduce((n, t) => n + t.missing, 0);
  if (!totalMissing || !strandedShopRows) return null;

  const summary = Object.fromEntries(
    tables.filter((t) => SHOP_TABLES.includes(t.table)).map((t) => [t.table, t.missing])
  );

  return { tables, totalMissing, sqliteShopRows, summary };
}

/**
 * Copy the stranded records into SQLite, adding only what is missing.
 *
 * Each table is written through replaceAll with existing-plus-new, which is
 * transactional in the main process, so a table is either fully updated or
 * untouched. Tables are independent: one failing does not abandon the rest,
 * and the result says which succeeded.
 */
export async function importStrandedRecords(found) {
  const sqlite = new SQLiteStore();
  await sqlite.init();
  const idb = new IndexedDBStore();
  await idb.init();

  const added = {};
  const failed = {};

  for (const { table } of found?.tables || []) {
    try {
      const existing = await safeGetAll(sqlite, table);
      const incoming = await safeGetAll(idb, table);
      const have = new Set(existing.map((r) => String(r?.id)));
      // Deduplicated as it is built, not merely filtered against `existing`:
      // the old store can itself hold two rows with one id (it was written by
      // a fallback nobody was watching), and replaceAll would carry both into
      // a table whose id is a primary key.
      const fresh = [];
      for (const row of incoming) {
        if (row?.id == null) continue;          // unmatchable, unmergeable
        const id = String(row.id);
        if (have.has(id)) continue;             // SQLite's copy always wins
        have.add(id);
        fresh.push(row);
      }
      if (!fresh.length) continue;

      await sqlite.replaceAll(table, [...existing, ...fresh]);
      added[table] = fresh.length;
    } catch (err) {
      failed[table] = err?.message || String(err);
    }
  }

  return {
    added,
    failed,
    totalAdded: Object.values(added).reduce((a, b) => a + b, 0),
    ok: Object.keys(failed).length === 0,
  };
}
