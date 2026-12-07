// ── Refusing to open on a substitute store ────────────────────────────────────
// The bug this replaces was observed, not theorised. A native-module mismatch
// produced "SQLite initialization failed, falling back to IndexedDB" and the
// app then started normally, presenting a working Store Settings — while
// agristore.db sat on disk, intact and unread.
//
// From a counter that looks like every customer, item and invoice having been
// destroyed; and every sale entered afterwards goes into a store nobody will
// ever read. The silent swap can lose a day's trading. A hard stop loses
// nothing, so the desktop app now stops.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StorageUnavailableScreen from "../components/StorageUnavailableScreen";

let mod;
// jsdom ships no IndexedDB. A stub that merely RECORDS the attempt is enough
// and is the thing worth asserting: whether the code reaches for browser
// storage at all, not whether a simulated IDB would have succeeded.
let idbOpen;
beforeEach(async () => {
  vi.resetModules();
  idbOpen = vi.fn(() => { throw new Error("indexeddb-attempted"); });
  global.indexedDB = { open: idbOpen };
  mod = await import("../services/localDatabase.js");
});
afterEach(() => { delete window.electronAPI; delete global.indexedDB; });

/** Electron, with SQLite's IPC probe failing the way a bad native module does. */
const electronWithBrokenSqlite = (error = "ERR_DLOPEN_FAILED: slice is not valid mach-o file") => {
  window.electronAPI = {
    isElectron: true,
    useSQLite: true,
    db: {
      status: vi.fn().mockResolvedValue({ ok: false, error, dbPath: "/Users/x/agristore.db" }),
      getAll: vi.fn().mockResolvedValue({ success: false, error: "SQLite not available" }),
    },
  };
};

describe("the desktop app refuses a substitute store", () => {
  it("throws rather than quietly handing back browser storage", async () => {
    electronWithBrokenSqlite();
    await expect(mod.getDatabase()).rejects.toThrow(/could not be opened/i);
  });

  it("reports the reason and the file, which is what support asks for", async () => {
    electronWithBrokenSqlite("database disk image is malformed");
    const probe = await mod.probeStorage();
    expect(probe.ok).toBe(false);
    expect(probe.detail).toMatch(/malformed/);
    expect(probe.dbPath).toBe("/Users/x/agristore.db");
  });

  it("does not create an IndexedDB store as a side effect", async () => {
    // The old path called new IndexedDBStore().init(), which CREATES the
    // database — so a machine that failed once came back with an empty store
    // that then looked legitimate.
    electronWithBrokenSqlite();
    await expect(mod.getDatabase()).rejects.toThrow(/could not be opened/i);
    expect(idbOpen).not.toHaveBeenCalled();
  });

  it("keeps refusing on a second attempt, rather than caching a fallback", async () => {
    electronWithBrokenSqlite();
    await expect(mod.getDatabase()).rejects.toThrow();
    await expect(mod.getDatabase()).rejects.toThrow();
  });
});

describe("retrying", () => {
  it("re-runs the real initialisation, not just the probe", async () => {
    // main.cjs initialises SQLite once, at window creation. A retry that only
    // re-read that flag could never succeed, so somebody who had just fixed
    // the cause would still be told to restart the computer.
    electronWithBrokenSqlite();
    const reinit = vi.fn().mockResolvedValue({ ok: true });
    window.electronAPI.db.reinit = reinit;
    await expect(mod.getDatabase()).rejects.toThrow();

    // the retry repairs the probe, the way a successful re-init would
    window.electronAPI.db.getAll.mockResolvedValue({ success: true, data: [] });
    const result = await mod.retryStorage();
    expect(reinit).toHaveBeenCalled();
    expect(result.ok).toBe(true);
  });

  it("reports the failure again when the cause is still there", async () => {
    electronWithBrokenSqlite();
    window.electronAPI.db.reinit = vi.fn().mockResolvedValue({ ok: false, error: "still locked" });
    const result = await mod.retryStorage();
    expect(result.ok).toBe(false);
    expect(result.detail).toBeTruthy();
  });

  it("survives a build with no reinit channel", async () => {
    electronWithBrokenSqlite();
    // no db.reinit at all
    const result = await mod.retryStorage();
    expect(result.ok).toBe(false);
  });
});

describe("a real browser is still allowed browser storage", () => {
  it("opens IndexedDB with no Electron bridge present", async () => {
    // Desktop-only hardening must not break the browser build, where SQLite
    // was never on offer and IndexedDB is the store of record.
    const probe = await mod.probeStorage();
    expect(probe).toEqual({ ok: true, mode: "browser" });
  });
});

describe("the explicit escape hatch", () => {
  it("is off until somebody chooses it", async () => {
    electronWithBrokenSqlite();
    expect(mod.isDegradedStorage()).toBe(false);
    await expect(mod.getDatabase()).rejects.toThrow();
  });

  it("reaches for browser storage only once chosen", async () => {
    electronWithBrokenSqlite();
    await expect(mod.getDatabase()).rejects.toThrow(/could not be opened/i);
    expect(idbOpen).not.toHaveBeenCalled();

    mod.acceptDegradedStorage();
    expect(mod.isDegradedStorage()).toBe(true);
    // It now attempts IndexedDB instead of refusing — the stub throws its own
    // distinctive error, which proves the attempt was made.
    await expect(mod.getDatabase()).rejects.toThrow(/indexeddb-attempted/);
    expect(idbOpen).toHaveBeenCalled();
  });
});

describe("what the shopkeeper is told", () => {
  const show = (props = {}) => render(
    <StorageUnavailableScreen
      detail="ERR_DLOPEN_FAILED"
      dbPath="/Users/x/agristore.db"
      onRetry={() => {}}
      {...props}
    />
  );

  it("leads with the records being safe, then says not to type anything", () => {
    show();
    expect(screen.getByText(/records are safe/i)).toBeInTheDocument();
    expect(screen.getByText(/do not enter any/i)).toBeInTheDocument();
  });

  it("shows the path and the reason, selectable", () => {
    show();
    expect(screen.getByText("/Users/x/agristore.db")).toBeInTheDocument();
    expect(screen.getByText("ERR_DLOPEN_FAILED")).toBeInTheDocument();
  });

  it("offers a retry", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    show({ onRetry });
    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("hides the escape hatch unless one is supplied", () => {
    show();
    expect(screen.queryByRole("button", { name: /without the shop database/i })).not.toBeInTheDocument();
  });

  it("words the escape hatch as a loss, not an option", async () => {
    const onContinueDegraded = vi.fn();
    const user = userEvent.setup();
    show({ onContinueDegraded });
    const btn = screen.getByRole("button", { name: /without the shop database/i });
    await user.click(btn);
    expect(onContinueDegraded).toHaveBeenCalled();
    // and it must not be the visually primary action
    expect(btn.className).not.toMatch(/t-btn-grad/);
  });

  it("survives having no reason to report", () => {
    expect(() => show({ detail: null, dbPath: null })).not.toThrow();
    expect(screen.getByText(/could not be opened/i)).toBeInTheDocument();
  });
});
