// ── What a lapsed licence looks like ──────────────────────────────────────────
// A ten-day key runs out and the app drops back to the activation screen. The
// screen a first-time installer sees and the screen a shopkeeper sees on the
// morning their trial lapsed are the same component, and they must not read
// the same: one is being set up, the other has just been locked out of their
// own till and wants to know where their invoices went.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import LicenseActivationPage from "../pages/LicenseActivationPage";

beforeEach(() => {
  window.electronAPI = {
    getMachineId: vi.fn().mockResolvedValue({ machineId: "TEST-MACHINE" }),
    activateLicense: vi.fn(),
  };
});

const show = (status) => render(<LicenseActivationPage onActivated={() => {}} status={status} />);

describe("activation screen after expiry", () => {
  it("says the licence expired, and names the day", async () => {
    show({ valid: false, status: "expired", expiryDate: "2026-11-28" });
    const line = await screen.findByText(/license expired/i);
    // The date is rendered by the app's own fmtDate, so assert the day is
    // present rather than pinning a format this test would then own.
    expect(line.textContent).toMatch(/28/);
  });

  it("states that the shop's records are still there", async () => {
    // The first question anyone asks. Expiry is a check against license.json
    // and never touches the database, so the screen can say so plainly.
    show({ valid: false, status: "expired", expiryDate: "2026-11-28" });
    expect(await screen.findByText(/your data is safe/i)).toBeInTheDocument();
  });

  it("survives an expired licence with no date recorded", async () => {
    show({ valid: false, status: "expired" });
    expect(await screen.findByText(/license expired/i)).toBeInTheDocument();
  });

  it("drops the date clause entirely when the date is unusable", async () => {
    // fmtDate takes the stored string apart on "-" and will happily turn
    // junk into "date/a/not", so the guard has to run BEFORE formatting.
    // The sentence must simply end.
    show({ valid: false, status: "expired", expiryDate: "not-a-date" });
    const line = await screen.findByText(/license expired/i);
    expect(line.textContent.trim()).toBe("Your license expired.");
  });

  it("keeps the first-run wording for a machine that was never activated", async () => {
    show({ valid: false, status: "not_activated" });
    expect(await screen.findByText(/Enter your license key to activate/i)).toBeInTheDocument();
    expect(screen.queryByText(/license expired/i)).not.toBeInTheDocument();
  });

  it("keeps the first-run wording when no status is passed at all", async () => {
    render(<LicenseActivationPage onActivated={() => {}} />);
    expect(await screen.findByText(/Enter your license key to activate/i)).toBeInTheDocument();
  });
});
