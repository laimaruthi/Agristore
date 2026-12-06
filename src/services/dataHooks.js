/**
 * Local Data Hooks - 100% Local Storage (No Firebase)
 * All data stored locally using IndexedDB
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { getDatabase, generateId } from './localDatabase.js';

/**
 * Local data hook - stores all data in IndexedDB
 * No cloud/Firebase - everything is local
 */
/**
 * Asks the operator before a write that would remove most of a collection.
 *
 * Kept as a named function rather than an inline window.confirm so the
 * threshold logic above can be tested without a browser dialog, and so there
 * is one place to swap in a themed dialog later.
 *
 * If no confirm is available (SSR, a test harness that has not stubbed it) the
 * write is ALLOWED. Silently blocking a legitimate bulk delete with no way to
 * see why is worse than the risk it guards: the hard block above still covers
 * the case that actually destroys a business's records.
 */
function confirmDestructiveWrite(message) {
  // Inside a deliberate bulk operation the operator has already been asked
  // once, for the operation as a whole. Asking again per collection would mean
  // up to eight dialogs for one restore, which is how a confirmation stops
  // being read.
  if (bulkWriteDepth > 0) return true;
  if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true;
  return window.confirm(message);
}

let bulkWriteDepth = 0;

/**
 * Marks a block of writes as one deliberate, already-confirmed operation —
 * restoring a backup, importing a file. Per-collection prompts are suppressed
 * between begin and end; the hard block on emptying a collection still
 * applies, because that one is never intentional.
 *
 * Depth-counted, and every caller must end it from a `finally` so a throw
 * part-way through a restore cannot leave prompts suppressed for the rest of
 * the session. The floor at zero means an unbalanced end cannot turn the
 * counter negative and disable the guard permanently.
 */
export function beginBulkWrite() {
  bulkWriteDepth += 1;
}

export function endBulkWrite() {
  bulkWriteDepth = Math.max(0, bulkWriteDepth - 1);
}

export function useLocalData(key, defaultValue = [], enabled = true) {
  const [value, setValue] = useState(defaultValue);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const valueRef = useRef(defaultValue);
  const dbRef = useRef(null);
  // The in-flight initial read. A write must wait for this, because a
  // functional updater resolves against valueRef.current — which is still the
  // empty default until the read lands. Adding a record in that window made
  // `[...p, newRecord]` a ONE-element array, and replaceAll() below then
  // deleted every other row for good.
  const loadDoneRef = useRef(null);
  
  // Map key names to local table names
  const tableMap = {
    'agristore_users': 'users',
    'agristore_customers': 'customers',
    'agristore_items': 'items',
    'agristore_invoices': 'invoices',
    'agristore_purchases': 'purchases',
    'agristore_companies': 'companies',
    'agristore_categories': 'categories',
    'agristore_purchase_items': 'purchase_items',
    'agristore_purchase_categories': 'purchase_categories',
    'agristore_activity': 'activity',
    'agristore_store': 'store_settings',
    'agristore_other_expenses': 'other_expenses',
    'agristore_category_gst': 'category_gst',
  };
  
  const tableName = tableMap[key] || key;

  // Load data on mount
  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      loadDoneRef.current = Promise.resolve();  // nothing to wait for
      return;
    }

    let mounted = true;

    async function loadData() {
      try {
        setLoading(true);
        const localDb = await getDatabase();
        dbRef.current = localDb;

        // Load from local database
        let localData;
        
        if (tableName === 'store_settings') {
          // Single object (store settings)
          const settings = await localDb.get('store_settings', 'main');
          localData = settings || defaultValue;
        } else {
          // Array of records
          localData = await localDb.getAll(tableName);
        }

        if (mounted) {
          if (localData && (Array.isArray(localData) ? localData.length > 0 : Object.keys(localData).length > 0)) {
            // Unwrap primitives and repair legacy corruption (string spread into numeric keys)
            let cleaned = Array.isArray(localData)
              ? localData.map((row) => {
                  if (row && typeof row === 'object' && '__value' in row) return row.__value;
                  if (row && typeof row === 'object') {
                    const meta = new Set(['id', 'updated_at', 'created_at']);
                    const ownKeys = Object.keys(row).filter((k) => !meta.has(k));
                    const allNumeric = ownKeys.length > 0 && ownKeys.every((k) => /^\d+$/.test(k));
                    if (allNumeric) {
                      // Reconstruct original string
                      return ownKeys
                        .map(Number)
                        .sort((a, b) => a - b)
                        .map((k) => row[k])
                        .join('');
                    }
                  }
                  return row;
                })
              : localData;

            // For arrays of primitives (e.g. categories), dedupe case-insensitively.
            // Storage previously could accumulate duplicates because writes were upserts.
            if (Array.isArray(cleaned) && cleaned.length > 0 && cleaned.every((v) => v == null || typeof v !== 'object')) {
              const seen = new Set();
              const out = [];
              cleaned.forEach((v) => {
                const k = String(v ?? '').trim().toLowerCase();
                if (k && !seen.has(k)) { seen.add(k); out.push(v); }
              });
              cleaned = out;
            }

            valueRef.current = cleaned;
            setValue(cleaned);
          }
          setLoading(false);
        }
      } catch (err) {
        console.error("Error loading " + key + ":", err);
        if (mounted) {
          setError(err.message);
          setLoading(false);
        }
      }
    }

    loadDoneRef.current = loadData();

    return () => {
      mounted = false;
    };
  }, [key, tableName, enabled]); // eslint-disable-line

  // Update function
  const updateValue = useCallback(async (newVal) => {
    // Wait for the initial read BEFORE resolving the updater, so a functional
    // updater composes against the stored rows instead of the empty default.
    // This ordering is also what makes a separate "don't let a late read
    // clobber this write" guard unnecessary: the read is always applied first,
    // so the write is always the newer value.
    if (loadDoneRef.current) {
      try { await loadDoneRef.current; } catch { /* a failed read must not block a write */ }
    }

    const resolved = typeof newVal === 'function' ? newVal(valueRef.current) : newVal;

    // ── Protection against accidental data loss ─────────────────────────────
    // Writes go through replaceAll() below, which deletes every row not in the
    // array it is given. A write that drops most of a collection is therefore
    // permanent, and the old guard only noticed a write of EXACTLY zero rows:
    // going from six customers to one passed straight through.
    //
    // Only record-shaped arrays are guarded. Primitive arrays (categories,
    // tags) legitimately get cleared and de-duplicated wholesale.
    if (Array.isArray(resolved) && Array.isArray(valueRef.current)) {
      const prev = valueRef.current;
      const prevLength = prev.length;
      const newLength = resolved.length;
      const removed = prevLength - newLength;
      const isRecordArray = prev.some((v) => v && typeof v === 'object' && !Array.isArray(v));

      if (isRecordArray && removed > 0) {
        // Emptying a sizeable collection stays a hard block — there is no
        // legitimate path in this app that clears every customer at once.
        if (newLength === 0 && prevLength > 3) {
          console.error("BLOCKED: Attempted to clear " + key + " with " + prevLength + " items");
          return;
        }

        // Everything else that removes most of the collection asks first.
        // Deleting one record at a time never trips this: it needs at least
        // three rows gone AND less than half the collection left.
        const emptyingSmall = newLength === 0;
        const majorDrop = prevLength >= 5 && removed >= 3 && newLength < prevLength / 2;

        if (emptyingSmall || majorDrop) {
          const label = String(key).replace(/^agristore_/, '').replace(/_/g, ' ');
          const ok = confirmDestructiveWrite(
            "This will remove " + removed + " of " + prevLength + " " + label + " and cannot be undone.\n\n" +
            (newLength === 0 ? "None will be left." : "Only " + newLength + " will be left.") +
            "\n\nContinue?"
          );
          if (!ok) {
            console.warn("CANCELLED: user declined removing " + removed + " of " + prevLength + " " + key);
            return;
          }
        }
      }
    }

    valueRef.current = resolved;
    setValue(resolved);

    try {
      const localDb = dbRef.current || await getDatabase();

      // Save to local database
      if (Array.isArray(resolved)) {
        const itemsWithMeta = resolved.map((item, idx) => {
          // Primitive (string/number/boolean) — wrap, don't spread (would corrupt strings into char-objects)
          if (item === null || typeof item !== 'object') {
            return {
              id: `__primitive_${idx}_${String(item)}`,
              __value: item,
              updated_at: Date.now(),
            };
          }
          return {
            ...item,
            id: item.id || generateId(),
            updated_at: Date.now(),
          };
        });
        // Use replaceAll so deletions actually persist (putAll alone only upserts → removed rows came back on reload)
        if (typeof localDb.replaceAll === 'function') {
          await localDb.replaceAll(tableName, itemsWithMeta);
        } else {
          await localDb.putAll(tableName, itemsWithMeta);
        }
      } else if (typeof resolved === 'object' && resolved !== null) {
        await localDb.put(tableName, {
          ...resolved,
          id: 'main',
          updated_at: Date.now(),
        });
      }
    } catch (err) {
      console.error("Error saving " + key + ":", err);
      setError(err.message);
    }
  }, [key, tableName]);

  // Return synced as true always (local = always synced)
  // Third slot is what App.jsx names `synced`. It used to be a hardcoded
  // `true`, so every "wait until the data is loaded" check in the app was
  // waiting on nothing — `usersSynced` was true before a single row had been
  // read. It now reports the real state.
  return [value, updateValue, !loading, loading, error];
}

/**
 * Hook for single record CRUD operations
 */
export function useLocalRecord(tableName) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const create = useCallback(async (data) => {
    setLoading(true);
    setError(null);
    try {
      const localDb = await getDatabase();
      const record = {
        ...data,
        id: data.id || generateId(),
        created_at: Date.now(),
        updated_at: Date.now(),
      };
      await localDb.put(tableName, record);
      setLoading(false);
      return record;
    } catch (err) {
      setError(err.message);
      setLoading(false);
      throw err;
    }
  }, [tableName]);

  const update = useCallback(async (id, updates) => {
    setLoading(true);
    setError(null);
    try {
      const localDb = await getDatabase();
      const existing = await localDb.get(tableName, id);
      if (!existing) throw new Error('Record not found');
      
      const record = {
        ...existing,
        ...updates,
        updated_at: Date.now(),
      };
      await localDb.put(tableName, record);
      setLoading(false);
      return record;
    } catch (err) {
      setError(err.message);
      setLoading(false);
      throw err;
    }
  }, [tableName]);

  const remove = useCallback(async (id) => {
    setLoading(true);
    setError(null);
    try {
      const localDb = await getDatabase();
      await localDb.delete(tableName, id);
      setLoading(false);
      return true;
    } catch (err) {
      setError(err.message);
      setLoading(false);
      throw err;
    }
  }, [tableName]);

  const get = useCallback(async (id) => {
    setLoading(true);
    setError(null);
    try {
      const localDb = await getDatabase();
      const record = await localDb.get(tableName, id);
      setLoading(false);
      return record;
    } catch (err) {
      setError(err.message);
      setLoading(false);
      throw err;
    }
  }, [tableName]);

  return { create, update, remove, get, loading, error };
}

/**
 * Network status hook (kept for compatibility)
 */
export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);
  
  return isOnline;
}

// Data mode is always 'local' for this version
export function getDataMode() {
  return 'local';
}

export function setDataMode(mode) {
  // No-op for local-only version
}

export default {
  useLocalData,
  useLocalRecord,
  useNetworkStatus,
  getDataMode,
  setDataMode,
};
