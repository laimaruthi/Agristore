// ── The issuance ledger ───────────────────────────────────────────────────────
// This file is the only record that a key was ever issued. There is no server
// copy and no way to reconstruct it — the keys themselves are machine-bound
// text files sitting in a folder. So the tests here are mostly about not
// losing it: a corrupt ledger must refuse rather than silently restart, a
// crash mid-write must not truncate it, and a renewal must not read as a
// second machine.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { derivePlan, fingerprint, readLedger, appendRecord, summarise } = require("../../scripts/license-ledger.cjs");
const { planName } = require("../../electron/license.cjs");
const { render } = require("../../scripts/license-report.cjs");

let dir, file;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "ledger-"));
  file = path.join(dir, "ledger.json");
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const rec = (over = {}) => ({
  machineId: "AAA", storeName: "Krishna Agro", plan: "Annual",
  validityDays: 365, issuedAt: "2026-01-01T00:00:00.000Z",
  expiryDate: "2027-01-01T00:00:00.000Z", keyFile: "k1.txt", ...over,
});

describe("reading and writing the ledger", () => {
  it("treats a missing ledger as empty, not as an error", () => {
    expect(readLedger(file)).toEqual([]);
  });

  it("refuses to read a corrupt ledger instead of starting a new one", () => {
    // Silently returning [] here would mean the next issuance OVERWRITES every
    // past record with a one-element list.
    fs.writeFileSync(file, "{ this is not json");
    expect(() => readLedger(file)).toThrow(/unreadable/i);
  });

  it("appends without losing what was already there", () => {
    appendRecord(rec({ keyFile: "k1.txt" }), file);
    appendRecord(rec({ keyFile: "k2.txt", machineId: "BBB" }), file);
    expect(readLedger(file).map((r) => r.keyFile)).toEqual(["k1.txt", "k2.txt"]);
  });

  it("leaves no half-written file behind", () => {
    appendRecord(rec(), file);
    expect(fs.existsSync(`${file}.tmp`)).toBe(false);
    expect(() => JSON.parse(fs.readFileSync(file, "utf8"))).not.toThrow();
  });

  it("does not store the key itself, only a fingerprint of it", () => {
    const key = "AGRI2.eyJtYWNoaW5lSWQiOiJBQUEifQ.sig";
    const fp = fingerprint(key);
    expect(fp).toHaveLength(12);
    expect(key).not.toContain(fp);
    expect(fingerprint(key)).toBe(fp);
    expect(fingerprint(key + "x")).not.toBe(fp);
  });
});

describe("what the status page counts", () => {
  const now = new Date("2026-12-08T00:00:00.000Z");

  it("counts machines, not keys, so a renewal is not a second install", () => {
    const s = summarise([
      rec({ machineId: "AAA", keyFile: "k1.txt", issuedAt: "2026-01-01T00:00:00.000Z" }),
      rec({ machineId: "AAA", keyFile: "k2.txt", issuedAt: "2026-06-01T00:00:00.000Z" }),
      rec({ machineId: "BBB", keyFile: "k3.txt" }),
    ], now);
    expect(s.totals.machines).toBe(2);
    expect(s.totals.keysIssued).toBe(3);
    expect(s.machines.find((m) => m.machineId === "AAA").issuances).toBe(2);
  });

  it("reports the LATEST key for a machine, not the first", () => {
    // A renewal that showed the old expiry would report a live machine as
    // expired, which is exactly backwards.
    const s = summarise([
      rec({ keyFile: "old.txt", issuedAt: "2026-01-01T00:00:00.000Z", expiryDate: "2026-02-01T00:00:00.000Z", plan: "Monthly" }),
      rec({ keyFile: "new.txt", issuedAt: "2026-11-01T00:00:00.000Z", expiryDate: "2027-11-01T00:00:00.000Z", plan: "Annual" }),
    ], now);
    expect(s.machines[0].plan).toBe("Annual");
    expect(s.machines[0].status).toBe("active");
  });

  it("separates expired, expiring and active by the day count", () => {
    const at = (iso) => rec({ machineId: iso, keyFile: iso, expiryDate: iso });
    const s = summarise([
      at("2026-12-01T00:00:00.000Z"),  // a week ago
      at("2026-12-11T00:00:00.000Z"),  // in 3 days
      at("2027-06-01T00:00:00.000Z"),  // months away
      rec({ machineId: "LIFE", keyFile: "life", expiryDate: null }),
    ], now);
    const by = Object.fromEntries(s.machines.map((m) => [m.machineId, m.status]));
    expect(by["2026-12-01T00:00:00.000Z"]).toBe("expired");
    expect(by["2026-12-11T00:00:00.000Z"]).toBe("expiring");
    expect(by["2027-06-01T00:00:00.000Z"]).toBe("active");
    expect(by.LIFE).toBe("lifetime");
  });

  it("puts what needs attention first", () => {
    const s = summarise([
      rec({ machineId: "OK", keyFile: "a", expiryDate: "2027-06-01T00:00:00.000Z" }),
      rec({ machineId: "GONE", keyFile: "b", expiryDate: "2026-10-01T00:00:00.000Z" }),
      rec({ machineId: "SOON", keyFile: "c", expiryDate: "2026-12-10T00:00:00.000Z" }),
    ], now);
    expect(s.machines.map((m) => m.machineId)).toEqual(["GONE", "SOON", "OK"]);
  });

  it("names a plan for records that never carried one", () => {
    const s = summarise([rec({ plan: undefined, validityDays: 10 })], now);
    expect(s.machines[0].plan).toMatch(/Trial/);
  });
});

describe("plan naming agrees on both sides", () => {
  // The generator names the plan it signs; the app names a plan for keys that
  // predate the field. If these two drifted, the status page and the
  // activation screen would call the same licence different things.
  it.each([
    [10, /Trial/],
    [30, "Monthly"],
    [365, "Annual"],
    [null, "Lifetime"],
  ])("%s days", (days, expected) => {
    const fromGenerator = derivePlan(days);
    const fromApp = planName({
      createdAt: "2026-01-01T00:00:00.000Z",
      expiryDate: days == null ? null : new Date(Date.parse("2026-01-01T00:00:00.000Z") + days * 86400000).toISOString(),
    });
    if (expected instanceof RegExp) {
      expect(fromGenerator).toMatch(expected);
      expect(fromApp).toMatch(expected);
    } else {
      expect(fromGenerator).toBe(expected);
      expect(fromApp).toBe(expected);
    }
  });
});

describe("the rendered page", () => {
  it("escapes customer-supplied text", () => {
    // Store names are typed by whoever issues the key and land straight in the
    // HTML. The page is opened locally, so a script tag here executes with
    // file access.
    const html = render(summarise([rec({ storeName: '<script>alert(1)</script>' })], new Date("2026-12-08T00:00:00.000Z")));
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("fetches nothing — it has to open from a folder", () => {
    const html = render(summarise([rec()], new Date("2026-12-08T00:00:00.000Z")));
    const external = html.match(/(?:src|href)="https?:\/\/[^"]*"/g) || [];
    expect(external).toEqual([]);
  });

  it("says plainly that it is an issuance record, not an install count", () => {
    const html = render(summarise([], new Date("2026-12-08T00:00:00.000Z")));
    expect(html).toMatch(/issuance/i);
    expect(html).toMatch(/private/i);
  });

  it("offers a re-issue command rather than pretending it can sign one", () => {
    const html = render(summarise([rec()], new Date("2026-12-08T00:00:00.000Z")));
    expect(html).toContain("generate-license.cjs");
    expect(html).toMatch(/never from this page/i);
  });
});
