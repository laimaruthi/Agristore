/**
 * The schema version marker.
 *
 * Migrations used to be ad-hoc ALTER TABLE statements re-run on every launch,
 * each re-deriving whether it had already been applied by inspecting
 * PRAGMA table_info. That works while every step is additive and cheap to
 * re-check, and stops working the moment one isn't: a step that rewrites rows,
 * drops a column or backfills a value cannot tell "already done" from "not
 * needed" by looking at the schema.
 *
 * These are structural — better-sqlite3 is built for Electron's ABI and will
 * not load here. The behavioural proof against real SQLite files lives in
 * scripts/verify-migrations.cjs (`npm run verify:migrations`).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const src = () => readFileSync(resolve(root, 'electron/database.cjs'), 'utf8');

/** Versions declared in the MIGRATIONS array, in source order. */
function declaredVersions() {
  const s = src();
  const block = s.slice(s.indexOf('const MIGRATIONS = ['), s.indexOf('function getSchemaVersion'));
  return [...block.matchAll(/^\s*version:\s*(\d+),/gm)].map((m) => Number(m[1]));
}

describe('the marker', () => {
  it('declares a schema version', () => {
    expect(src()).toMatch(/const SCHEMA_VERSION = \d+;/);
  });

  it('reads the version from the file header, not a table', () => {
    // PRAGMA user_version is a writable integer in SQLite's own header, so it
    // survives a VACUUM and cannot be lost by a table being recreated.
    expect(src()).toMatch(/db\.pragma\('user_version'/);
  });

  it('matches the highest declared migration', () => {
    const declared = declaredVersions();
    const latest = Math.max(...declared);
    const constant = Number(src().match(/const SCHEMA_VERSION = (\d+);/)[1]);
    expect(constant, `SCHEMA_VERSION is ${constant} but the highest migration is ${latest}`).toBe(latest);
  });
});

describe('the migration list', () => {
  it('is append-only: versions are unique and ascending', () => {
    // Renumbering or editing a released entry breaks every database that has
    // already recorded running it.
    const v = declaredVersions();
    expect(v.length).toBeGreaterThan(0);
    expect(new Set(v).size, 'duplicate migration versions').toBe(v.length);
    expect([...v].sort((a, b) => a - b), 'migrations are out of order').toEqual(v);
  });

  it('starts at 1, so an unversioned database (0) is always behind', () => {
    // Every database in the wild today reports 0. If the first migration were
    // numbered 0 it would never run on them.
    expect(Math.min(...declaredVersions())).toBe(1);
  });

  it('names every migration', () => {
    const s = src();
    const block = s.slice(s.indexOf('const MIGRATIONS = ['), s.indexOf('function getSchemaVersion'));
    expect((block.match(/name: '/g) || []).length).toBe(declaredVersions().length);
  });
});

describe('applying a migration', () => {
  it('stamps the version inside the same transaction as the work', () => {
    // Committing the work without the version re-runs it forever; committing
    // the version without the work skips it forever. Both must be impossible.
    const s = src();
    const fn = s.slice(s.indexOf('const apply = db.transaction'), s.indexOf('apply();'));
    expect(fn).toMatch(/m\.up\(\)/);
    expect(fn).toMatch(/user_version = \$\{m\.version\}/);
  });

  it('only runs migrations newer than the stored version', () => {
    expect(src()).toMatch(/MIGRATIONS\.filter\(\(m\) => m\.version > current\)/);
  });

  it('refuses to touch a database from a newer build', () => {
    // put() rewrites whole rows, so a column this build cannot see would be
    // written back as NULL.
    const s = src();
    expect(s).toMatch(/if \(current > SCHEMA_VERSION\)/);
    const guard = s.slice(s.indexOf('if (current > SCHEMA_VERSION)'), s.indexOf('const pending'));
    expect(guard).toMatch(/NEWER than this build/);
    expect(guard, 'the newer-database branch must not migrate or stamp').not.toMatch(/db\.transaction|user_version = /);
  });

  it('leaves the version unadvanced when a migration fails', () => {
    // The transaction rolls the work back; the policy is to warn and keep the
    // app usable, so the step retries next launch.
    const s = src();
    const fn = s.slice(s.indexOf('function runMigrations'), s.indexOf('// Generate a unique id'));
    expect(fn).toMatch(/catch \(err\)/);
    expect(fn).toMatch(/Migration warning/);
  });
});

describe('diagnosability', () => {
  it('reports the schema version in the health check', () => {
    expect(src()).toMatch(/schemaVersion: getSchemaVersion\(\)/);
    expect(src()).toMatch(/expectedSchemaVersion: SCHEMA_VERSION/);
  });

  it('exports the version for callers', () => {
    expect(src()).toMatch(/^\s*getSchemaVersion,$/m);
    expect(src()).toMatch(/^\s*SCHEMA_VERSION,$/m);
  });
});
