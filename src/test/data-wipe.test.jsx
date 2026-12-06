/**
 * The load-before-write race in useLocalData.
 *
 * Every page in this app adds records with a functional updater:
 *
 *     setCustomers((p) => [...p, { ...form, id: newId(customers) }]);
 *
 * `p` is whatever useLocalData currently holds. On mount that is the DEFAULT
 * value — an empty array — and it stays empty until the asynchronous load from
 * SQLite finishes. There is nothing stopping a write from happening in that
 * window.
 *
 * When one does, `[...p, newCustomer]` evaluates to a ONE-ELEMENT array, and
 * the write path calls replaceAll() with it. replaceAll deletes every row not
 * present — so the other customers are removed from the database permanently.
 * A later load then reads back the truncated table and the loss looks like it
 * was always that way.
 *
 * This is not a theoretical ordering concern: adding a customer on a slow or
 * large database is exactly the sequence above.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const EXISTING = [
  { id: 1, name: 'Murugan S' }, { id: 2, name: 'Selvam R' },
  { id: 3, name: 'Kannan M' },  { id: 4, name: 'Lakshmi A' },
  { id: 5, name: 'Ravi K' },    { id: 6, name: 'Devi P' },
];

// A database whose read can be held open, so the race is deterministic rather
// than dependent on how fast the test machine is.
let releaseRead;
const calls = { replaceAll: [], putAll: [], put: [] };

const fakeDb = {
  getAll: vi.fn(() => new Promise((res) => { releaseRead = () => res(EXISTING); })),
  get: vi.fn(async () => null),
  put: vi.fn(async (t, r) => { calls.put.push(r); }),
  putAll: vi.fn(async (t, rows) => { calls.putAll.push(rows); }),
  replaceAll: vi.fn(async (t, rows) => { calls.replaceAll.push(rows); }),
  delete: vi.fn(async () => {}),
};

vi.mock('../services/localDatabase.js', () => ({
  getDatabase: vi.fn(async () => fakeDb),
  generateId: () => Math.random().toString(36).slice(2),
}));

import { useLocalData, beginBulkWrite, endBulkWrite } from '../services/dataHooks';

beforeEach(() => {
  calls.replaceAll = []; calls.putAll = []; calls.put = [];
  releaseRead = undefined;
  vi.clearAllMocks();
});
afterEach(() => vi.restoreAllMocks());

describe('writing before the initial load has finished', () => {
  it('does not truncate the table when a record is added mid-load', async () => {
    const { result } = renderHook(() => useLocalData('agristore_customers', []));

    // getDatabase() is itself async, so wait until the read is genuinely
    // in flight before trying to release it.
    await waitFor(() => expect(fakeDb.getAll).toHaveBeenCalled());

    // The load is still in flight — this is the window every page can hit.
    expect(result.current[0]).toEqual([]);

    // The exact call CustomersPage makes when you press Save on a new customer.
    await act(async () => {
      result.current[1]((p) => [...p, { id: 99, name: 'New Buyer' }]);
      releaseRead();                       // load lands while the write is in flight
      await Promise.resolve();
    });

    await waitFor(() => expect(calls.replaceAll.length).toBeGreaterThan(0));

    const written = calls.replaceAll[calls.replaceAll.length - 1];
    const names = written.map((r) => r.name);

    // The new buyer must be there...
    expect(names).toContain('New Buyer');
    // ...and so must all six that were already saved. Writing just the one is
    // the bug: replaceAll would delete the other six rows for good.
    for (const c of EXISTING) {
      expect(names, `"${c.name}" was wiped by a write that raced the load`).toContain(c.name);
    }
  });

  it('keeps the newer write when the load lands after it', async () => {
    // Replacing six rows with one is also a major drop, so the confirmation
    // guard fires here too. This test is about load/write ORDERING, so the
    // prompt is answered yes and the drop guard gets its own tests below.
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    const { result } = renderHook(() => useLocalData('agristore_customers', []));
    await waitFor(() => expect(fakeDb.getAll).toHaveBeenCalled());

    await act(async () => {
      result.current[1]([{ id: 7, name: 'Only This One' }]);  // a direct set
      releaseRead();
      await Promise.resolve();
    });

    // A load that completes afterwards must not resurrect the old rows over a
    // deliberate, newer write — that would undo the user's action.
    await waitFor(() => {
      expect(result.current[0].map((c) => c.name)).toEqual(['Only This One']);
    });
  });
});

// ── The confirmation prompt on destructive writes ───────────────────────────
describe('removing most of a collection', () => {
  /** Mounts the hook with the six customers already loaded. */
  async function loaded() {
    const hook = renderHook(() => useLocalData('agristore_customers', []));
    await waitFor(() => expect(fakeDb.getAll).toHaveBeenCalled());
    await act(async () => { releaseRead(); await Promise.resolve(); });
    await waitFor(() => expect(hook.result.current[0]).toHaveLength(6));
    return hook;
  }

  const write = async (hook, next) => {
    await act(async () => { hook.result.current[1](next); await Promise.resolve(); });
    await act(async () => { await Promise.resolve(); });
  };

  it('asks before a write that drops most of the records', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const hook = await loaded();
    await write(hook, EXISTING.slice(0, 1));              // 6 -> 1

    expect(confirm).toHaveBeenCalledTimes(1);
    const msg = confirm.mock.calls[0][0];
    // The prompt has to say what is actually at stake, not "are you sure?".
    expect(msg).toMatch(/remove 5 of 6 customers/);
    expect(msg).toMatch(/Only 1 will be left/);
    expect(msg).toMatch(/cannot be undone/);
  });

  it('does not write when the prompt is declined', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const hook = await loaded();
    const before = calls.replaceAll.length;
    await write(hook, EXISTING.slice(0, 1));

    expect(calls.replaceAll.length, 'a declined write still hit the database').toBe(before);
    expect(hook.result.current[0]).toHaveLength(6);
  });

  it('writes through once the prompt is accepted', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const hook = await loaded();
    await write(hook, EXISTING.slice(0, 1));

    await waitFor(() => expect(calls.replaceAll.length).toBeGreaterThan(0));
    expect(calls.replaceAll.at(-1)).toHaveLength(1);
  });

  it('never asks when deleting one record at a time', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const hook = await loaded();
    await write(hook, EXISTING.slice(0, 5));              // 6 -> 5
    // A prompt on every single delete would train people to click through it,
    // which is how a real confirmation stops being read.
    expect(confirm).not.toHaveBeenCalled();
  });

  it('never asks when half the collection survives', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const hook = await loaded();
    await write(hook, EXISTING.slice(0, 3));              // 6 -> 3, exactly half
    expect(confirm).not.toHaveBeenCalled();
  });

  it('still hard-blocks emptying a sizeable collection, with no prompt', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const hook = await loaded();
    const before = calls.replaceAll.length;
    await write(hook, []);                                 // 6 -> 0

    // Not a question. There is no legitimate path that clears every customer.
    expect(confirm).not.toHaveBeenCalled();
    expect(calls.replaceAll.length).toBe(before);
    expect(hook.result.current[0]).toHaveLength(6);
  });

  it('proceeds without a prompt when confirm is unavailable', async () => {
    // Blocking silently, with no way for the operator to see why, is worse
    // than the risk — the hard block above still covers the destructive case.
    const original = window.confirm;
    // eslint-disable-next-line no-global-assign
    delete window.confirm;
    try {
      const hook = await loaded();
      await write(hook, EXISTING.slice(0, 1));
      await waitFor(() => expect(calls.replaceAll.length).toBeGreaterThan(0));
    } finally {
      window.confirm = original;
    }
  });
});

// ── The synced flag ─────────────────────────────────────────────────────────
describe('the synced flag', () => {
  it('is false until the first read lands, then true', async () => {
    // It was hardcoded `true`, so App.jsx's `usersSynced` guard was waiting on
    // nothing and ran against an empty users list.
    const { result } = renderHook(() => useLocalData('agristore_customers', []));
    await waitFor(() => expect(fakeDb.getAll).toHaveBeenCalled());

    expect(result.current[2], 'reported synced before reading anything').toBe(false);

    await act(async () => { releaseRead(); await Promise.resolve(); });
    await waitFor(() => expect(result.current[2]).toBe(true));
  });
});

// ── Suppressing the prompt for a deliberate bulk operation ──────────────────
describe('bulk-write scope', () => {
  async function loaded() {
    const hook = renderHook(() => useLocalData('agristore_customers', []));
    await waitFor(() => expect(fakeDb.getAll).toHaveBeenCalled());
    await act(async () => { releaseRead(); await Promise.resolve(); });
    await waitFor(() => expect(hook.result.current[0]).toHaveLength(6));
    return hook;
  }
  const write = async (hook, next) => {
    await act(async () => { hook.result.current[1](next); await Promise.resolve(); });
    await act(async () => { await Promise.resolve(); });
  };

  it('does not ask again inside a restore', async () => {
    // Restore already asked once, for the whole operation. Eight more dialogs
    // — one per collection — is how a confirmation stops being read.
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const hook = await loaded();

    beginBulkWrite();
    try { await write(hook, EXISTING.slice(0, 1)); } finally { endBulkWrite(); }

    expect(confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(calls.replaceAll.length).toBeGreaterThan(0));
  });

  it('asks again once the bulk operation has ended', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const hook = await loaded();

    beginBulkWrite();
    endBulkWrite();
    await write(hook, EXISTING.slice(0, 1));

    // A scope that leaked would disable the guard for the rest of the session.
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('still hard-blocks emptying a collection inside a restore', async () => {
    // Suppression covers the "are you sure" question, not the one case that is
    // never intentional.
    const hook = await loaded();
    const before = calls.replaceAll.length;

    beginBulkWrite();
    try { await write(hook, []); } finally { endBulkWrite(); }

    expect(calls.replaceAll.length).toBe(before);
    expect(hook.result.current[0]).toHaveLength(6);
  });

  it('is not broken for later restores by an unbalanced end', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    endBulkWrite(); endBulkWrite(); endBulkWrite();   // stray ends
    const hook = await loaded();

    // The damage from a counter allowed below zero is not visible on the
    // stray calls themselves — a negative depth fails the `> 0` check exactly
    // as zero does. It shows up on the NEXT genuine restore: begin() would
    // only lift -3 to -2, so suppression silently stops working.
    beginBulkWrite();
    try { await write(hook, EXISTING.slice(0, 1)); } finally { endBulkWrite(); }

    expect(confirm).not.toHaveBeenCalled();
  });
});
