// ── Warning before the licence runs out ───────────────────────────────────────
// The failure this prevents: a shop discovers its ten-day key expired because
// the till stopped, mid-queue, and the machine ID needed to request a renewal
// is behind the screen refusing to let them in.
//
// Two things are easy to get wrong and both are tested here. The notice has
// to scale with the term — a week's warning on a ten-day trial is most of the
// trial, and the banner becomes the screen. And dismissal has to last a day,
// not forever: "don't show again" on day one is the same as never warning.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expiryWarning, warnWithinDays, isDismissed, dismissForToday, WARN_FLOOR_DAYS, WARN_CEILING_DAYS } from "../utils/licenseWarning";
import LicenseExpiryBanner from "../components/LicenseExpiryBanner";

const DAY = 86400000;
const NOW = new Date("2026-12-08T09:00:00.000Z");

/** A valid licence with `daysLeft` remaining out of a `termDays` term. */
const licence = (daysLeft, termDays = 365, over = {}) => ({
  valid: true,
  status: "active",
  plan: termDays <= 14 ? `Trial (${termDays} days)` : "Annual",
  machineId: "A1B2C3D4E5F6A1B2C3D4E5F6",
  issuedAt: new Date(NOW.getTime() - (termDays - daysLeft) * DAY).toISOString(),
  expiryDate: new Date(NOW.getTime() + daysLeft * DAY).toISOString(),
  ...over,
});

beforeEach(() => { try { localStorage.clear(); } catch { /* ignore */ } });
afterEach(() => vi.useRealTimers());

describe("how much notice to give", () => {
  it("scales with the term", () => {
    expect(warnWithinDays(10)).toBe(3);     // a trial gets days, not a week
    expect(warnWithinDays(30)).toBe(6);
    expect(warnWithinDays(365)).toBe(14);
  });

  it("never nags for most of a short trial, nor warns too late on a long one", () => {
    for (const term of [1, 5, 10, 14, 30, 90, 180, 365, 3650]) {
      const d = warnWithinDays(term);
      expect(d, `${term}-day term`).toBeGreaterThanOrEqual(WARN_FLOOR_DAYS);
      expect(d, `${term}-day term`).toBeLessThanOrEqual(WARN_CEILING_DAYS);
      // Never more than a third of the term — the warning must not be the
      // normal state of the app.
      if (term >= WARN_FLOOR_DAYS * 3) expect(d / term, `${term}-day term`).toBeLessThanOrEqual(0.34);
    }
  });

  it("falls back to a week when the term cannot be worked out", () => {
    // Keys issued before createdAt was recorded.
    expect(warnWithinDays(null)).toBe(7);
    // The boundary is inclusive: seven days out it shows, eight it does not.
    expect(expiryWarning({ ...licence(7, 365), issuedAt: null }, NOW)).not.toBeNull();
    expect(expiryWarning({ ...licence(8, 365), issuedAt: null }, NOW)).toBeNull();
  });
});

describe("when the warning appears", () => {
  it("stays quiet with plenty of time left", () => {
    expect(expiryWarning(licence(9, 10), NOW)).toBeNull();
    expect(expiryWarning(licence(60, 365), NOW)).toBeNull();
  });

  it("appears inside the notice period", () => {
    expect(expiryWarning(licence(3, 10), NOW)?.daysLeft).toBe(3);
    expect(expiryWarning(licence(14, 365), NOW)?.daysLeft).toBe(14);
  });

  it("never warns about a lifetime licence", () => {
    expect(expiryWarning({ valid: true, expiryDate: null, plan: "Lifetime" }, NOW)).toBeNull();
  });

  it("stays out of the way once the licence has actually lapsed", () => {
    // The activation screen owns that case, and a banner saying a licence is
    // "about to" expire alongside it would be nonsense.
    expect(expiryWarning(licence(-1, 10), NOW)).toBeNull();
    expect(expiryWarning({ valid: false, status: "expired", expiryDate: "2026-12-01" }, NOW)).toBeNull();
  });

  it("turns urgent on the last day", () => {
    expect(expiryWarning(licence(2, 10), NOW).urgent).toBe(false);
    expect(expiryWarning(licence(1, 10), NOW).urgent).toBe(true);
    expect(expiryWarning(licence(0, 10), NOW).urgent).toBe(true);
  });

  it("survives a licence with a nonsense date", () => {
    expect(expiryWarning({ valid: true, expiryDate: "not-a-date" }, NOW)).toBeNull();
    expect(expiryWarning(null, NOW)).toBeNull();
  });
});

describe("dismissal lasts a day", () => {
  it("hides it for the rest of today", () => {
    const w = expiryWarning(licence(3, 10), NOW);
    expect(isDismissed(w, NOW)).toBe(false);
    dismissForToday(NOW);
    expect(isDismissed(w, NOW)).toBe(true);
  });

  it("brings it back tomorrow", () => {
    const w = expiryWarning(licence(3, 10), NOW);
    dismissForToday(NOW);
    const tomorrow = new Date(NOW.getTime() + DAY);
    expect(isDismissed(w, tomorrow)).toBe(false);
  });

  it("cannot be dismissed on the last day", () => {
    dismissForToday(NOW);
    expect(isDismissed(expiryWarning(licence(1, 10), NOW), NOW)).toBe(false);
  });
});

describe("the banner itself", () => {
  const show = (daysLeft, term = 10) =>
    render(<LicenseExpiryBanner warning={expiryWarning(licence(daysLeft, term), NOW)} />);

  it("renders nothing when there is nothing to warn about", () => {
    const { container } = render(<LicenseExpiryBanner warning={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("says how long is left and names the plan", () => {
    show(3);
    expect(screen.getByRole("status")).toHaveTextContent(/in 3 days/i);
    expect(screen.getByRole("status")).toHaveTextContent(/Trial/);
  });

  it("carries the machine ID, which is what a renewal request needs", () => {
    show(3);
    expect(screen.getByRole("status")).toHaveTextContent(/Machine ID/i);
    expect(screen.getByRole("status")).toHaveTextContent(/A1B2C3D4E5F6/);
    expect(screen.getByRole("button", { name: /copy/i })).toBeInTheDocument();
  });

  it("offers to go away until tomorrow, and does", async () => {
    const user = userEvent.setup();
    show(3);
    await user.click(screen.getByRole("button", { name: /hide until tomorrow/i }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("drops the hide button on the last day", () => {
    show(1);
    expect(screen.getByRole("status")).toHaveTextContent(/tomorrow/i);
    expect(screen.queryByRole("button", { name: /hide until tomorrow/i })).not.toBeInTheDocument();
  });

  it("reads as more serious when it is", () => {
    const { container, unmount } = show(3);
    expect(container.querySelector(".bg-amber-600")).toBeTruthy();
    expect(container.querySelector(".bg-red-600")).toBeFalsy();
    unmount();
    const urgent = show(0);
    expect(urgent.container.querySelector(".bg-red-600")).toBeTruthy();
  });

  it("stays off the printed page", () => {
    show(3);
    expect(screen.getByRole("status").className).toContain("no-print");
  });
});
