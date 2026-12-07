// ── Records stranded in the old store ────────────────────────────────────────
// v1.6.2 stops the app opening on a substitute store when SQLite FAILS. This
// is the half that fix cannot see: SQLite opens perfectly, and is empty, while
// the shop's records sit in the IndexedDB store an older silent fallback wrote
// them to. From the app's point of view nothing is wrong. From the counter the
// entire shop is missing.
//
// Observed state on a real machine: 322 customers, 131 items and 213 invoices
// in IndexedDB; six test rows in SQLite.
//
// The property that matters most here is that importing can never destroy
// anything. The person clicking it has just been told their records are
// missing and is in no position to reason about a merge.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StrandedRecordsScreen from "../components/StrandedRecordsScreen";

let svc, sqliteRows, idbRows, replaceCalls;

/** Table contents for each store, swapped per test. */
const makeStores = () => {
  class FakeStore {
    constructor(bag, name) { this.bag = bag; this.name = name; }
    async init() { return this; }
    async getAll(table) { return this.bag[table] ? [...this.bag[table]] : []; }
    async replaceAll(table, rows) {
      replaceCalls.push({ store: this.name, table, rows });
      this.bag[table] = [...rows];
    }
  }
  return { FakeStore };
};

beforeEach(async () => {
  vi.resetModules();
  sqliteRows = {};
  idbRows = {};
  replaceCalls = [];
  global.indexedDB = {};                       // merely "exists"
  window.electronAPI = { isElectron: true, useSQLite: true, db: {} };

  const { FakeStore } = makeStores();
  vi.doMock("../services/localDatabase.js", () => ({
    SQLiteStore: class extends FakeStore { constructor() { super(sqliteRows, "sqlite"); } },
    IndexedDBStore: class extends FakeStore { constructor() { super(idbRows, "idb"); } },
  }));
  svc = await import("../services/storageRecovery.js");
});

afterEach(() => { delete window.electronAPI; delete global.indexedDB; vi.doUnmock("../services/localDatabase.js"); });

const customer = (id) => ({ id, name: `Customer ${id}` });

describe("noticing that records are stranded", () => {
  it("says nothing when both stores are empty — a fresh install", () => {
    return expect(svc.findStrandedRecords()).resolves.toBeNull();
  });

  it("says nothing when SQLite already holds the records", async () => {
    sqliteRows.customers = [customer(1), customer(2)];
    idbRows.customers = [customer(1), customer(2)];
    await expect(svc.findStrandedRecords()).resolves.toBeNull();
  });

  it("finds a shop sitting in the old store", async () => {
    sqliteRows.customers = [];
    idbRows.customers = Array.from({ length: 322 }, (_, i) => customer(i + 1));
    idbRows.items = Array.from({ length: 131 }, (_, i) => ({ id: `i${i}` }));
    const found = await svc.findStrandedRecords();
    expect(found.totalMissing).toBe(453);
    expect(found.summary).toEqual({ customers: 322, items: 131 });
  });

  it("does not offer to merge into a shop that already has records", async () => {
    // Caught live, and the single most important rule here. A machine whose
    // shop had already been moved into SQLite still differed from IndexedDB
    // in incidental rows — a stale user id, a few hundred activity entries —
    // and prompting on "any record SQLite lacks" offered to re-import a shop
    // that was plainly already there. Importing into a live shop is a merge,
    // and nobody should be asked to approve one at startup.
    sqliteRows.customers = Array.from({ length: 322 }, (_, i) => customer(i + 1));
    idbRows.customers = Array.from({ length: 322 }, (_, i) => customer(i + 1));
    idbRows.activity = Array.from({ length: 400 }, (_, i) => ({ id: `a${i}` }));
    idbRows.users = [{ id: "stale-user" }];
    await expect(svc.findStrandedRecords()).resolves.toBeNull();
  });

  it("declines even when the old store has MORE than the live shop", async () => {
    // The sharp version of the rule. SQLite holds a working shop; IndexedDB
    // holds that shop plus a few records it never received. Offering to
    // "recover" here is proposing a merge into live data on startup, which is
    // not a decision to hand somebody at the till.
    sqliteRows.customers = Array.from({ length: 322 }, (_, i) => customer(i + 1));
    idbRows.customers = [
      ...Array.from({ length: 322 }, (_, i) => customer(i + 1)),
      customer("extra-1"), customer("extra-2"),
    ];
    await expect(svc.findStrandedRecords()).resolves.toBeNull();
  });

  it("does not fire for a fresh install that has only logged some activity", async () => {
    idbRows.activity = [{ id: "a1" }, { id: "a2" }];
    await expect(svc.findStrandedRecords()).resolves.toBeNull();
  });

  it("still counts per-table when the shop IS empty", async () => {
    idbRows.customers = [customer(1), customer(2)];
    idbRows.activity = [{ id: "a1" }];
    const found = await svc.findStrandedRecords();
    expect(found.summary).toEqual({ customers: 2 });
    expect(found.totalMissing).toBe(3);   // activity comes along once we import
  });

  it("ignores records with no id, which cannot be matched or merged", async () => {
    idbRows.customers = [customer(1), { name: "no id" }];
    const found = await svc.findStrandedRecords();
    expect(found.totalMissing).toBe(1);
  });

  it("leaves the transient tables alone", async () => {
    // sync_queue is an outbox and `settings` is superseded by store_settings;
    // importing either would resurrect stale state.
    idbRows.sync_queue = [{ id: "q1" }];
    idbRows.settings = [{ id: "s1" }];
    await expect(svc.findStrandedRecords()).resolves.toBeNull();
  });

  it("stays silent outside the desktop app", async () => {
    delete window.electronAPI;
    idbRows.customers = [customer(1)];
    await expect(svc.findStrandedRecords()).resolves.toBeNull();
  });
});

describe("importing can never destroy anything", () => {
  // The merge guarantees are tested by calling the importer directly with an
  // explicit plan. Deriving the plan from findStrandedRecords() here would
  // couple these to the "is the shop empty" gate and — worse — make them pass
  // vacuously the moment that gate declines, which is exactly what happened
  // when the gate was added.
  const plan = (...tables) => ({ tables: tables.map((table) => ({ table })) });

  it("adds only the missing records", async () => {
    sqliteRows.customers = [customer("keep")];
    idbRows.customers = [customer("keep"), customer("new1"), customer("new2")];
    const result = await svc.importStrandedRecords(plan("customers"));
    expect(result.added).toEqual({ customers: 2 });
    expect(sqliteRows.customers.map((r) => r.id).sort()).toEqual(["keep", "new1", "new2"]);
  });

  it("never overwrites a record SQLite already has", async () => {
    // Same id, different content. SQLite's copy is the one that survives.
    sqliteRows.customers = [{ id: "1", name: "Correct name" }];
    idbRows.customers = [{ id: "1", name: "Stale name" }, customer("2")];
    const result = await svc.importStrandedRecords(plan("customers"));
    expect(result.added).toEqual({ customers: 1 });
    expect(sqliteRows.customers.find((r) => r.id === "1").name).toBe("Correct name");
  });

  it("writes each table whole, through the transactional path", async () => {
    sqliteRows.customers = [customer("a")];
    idbRows.customers = [customer("a"), customer("b")];
    await svc.importStrandedRecords(plan("customers"));
    const call = replaceCalls.find((c) => c.table === "customers");
    expect(call.store).toBe("sqlite");
    expect(call.rows).toHaveLength(2);
  });

  it("leaves a table alone when there is nothing new in it", async () => {
    sqliteRows.customers = [customer("a")];
    idbRows.customers = [customer("a")];
    const result = await svc.importStrandedRecords(plan("customers"));
    expect(result.totalAdded).toBe(0);
    expect(replaceCalls).toHaveLength(0);
  });

  it("writes one row per id, even when the old store holds duplicates", async () => {
    // The fallback store was written by code nobody was watching, so it can
    // hold the same id twice. replaceAll would carry both into a table whose
    // id is a primary key.
    sqliteRows.customers = [{ id: "1", name: "Correct name" }];
    idbRows.customers = [
      { id: "1", name: "Stale name" },
      { id: "2", name: "First" },
      { id: "2", name: "Duplicate" },
    ];
    const result = await svc.importStrandedRecords(plan("customers"));
    expect(result.added).toEqual({ customers: 1 });
    const written = replaceCalls.find((c) => c.table === "customers").rows;
    expect(written.map((r) => r.id)).toEqual(["1", "2"]);
    expect(written.find((r) => r.id === "1").name).toBe("Correct name");
    expect(written.find((r) => r.id === "2").name).toBe("First");
  });

  it("carries on when one table fails, and says which", async () => {
    idbRows.customers = [customer(1)];
    idbRows.items = [{ id: "i1" }];
    const { SQLiteStore } = await import("../services/localDatabase.js");
    const original = SQLiteStore.prototype.replaceAll;
    SQLiteStore.prototype.replaceAll = async function (table, rows) {
      if (table === "customers") throw new Error("disk full");
      return original.call(this, table, rows);
    };
    const result = await svc.importStrandedRecords(plan("customers", "items"));
    SQLiteStore.prototype.replaceAll = original;

    expect(result.ok).toBe(false);
    expect(result.failed.customers).toMatch(/disk full/);
    expect(result.added.items).toBe(1);      // the others still went through
  });
});

describe("what the shopkeeper is shown", () => {
  const found = {
    totalMissing: 453,
    tables: [
      { table: "customers", missing: 322, inSqlite: 0, inIdb: 322 },
      { table: "items", missing: 131, inSqlite: 0, inIdb: 131 },
    ],
    summary: { customers: 322, items: 131 },
  };
  const show = (props = {}) =>
    render(<StrandedRecordsScreen found={found} onImport={() => {}} onSkip={() => {}} {...props} />);

  it("leads with nothing being lost, and counts what was found", () => {
    show();
    expect(screen.getByText(/Nothing has been lost/i)).toBeInTheDocument();
    expect(screen.getByText(/322 customers · 131 items/)).toBeInTheDocument();
  });

  it("promises addition, not replacement", () => {
    show();
    expect(screen.getByText(/Nothing already there is changed or removed/i)).toBeInTheDocument();
  });

  it("imports on request", async () => {
    const onImport = vi.fn();
    const user = userEvent.setup();
    show({ onImport });
    await user.click(screen.getByRole("button", { name: /import 453 records/i }));
    expect(onImport).toHaveBeenCalled();
  });

  it("can be put off", async () => {
    const onSkip = vi.fn();
    const user = userEvent.setup();
    show({ onSkip });
    await user.click(screen.getByRole("button", { name: /not now/i }));
    expect(onSkip).toHaveBeenCalled();
  });

  it("locks both buttons while it runs, so it cannot be started twice", () => {
    show({ busy: true });
    expect(screen.getByRole("button", { name: /importing/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /not now/i })).toBeDisabled();
  });

  it("reports a failure instead of pretending it worked", () => {
    show({ error: "customers: disk full" });
    expect(screen.getByText(/did not finish/i)).toBeInTheDocument();
    expect(screen.getByText(/disk full/)).toBeInTheDocument();
  });
});
