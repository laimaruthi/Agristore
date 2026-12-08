// ── Store Settings sections ──────────────────────────────────────────────────
// Twelve cards in one flat list ran to nearly three screens, and every card was
// equally prominent — the shop's own name sat beside SQLite maintenance. Half
// of them are short, so most of the page was air: "Theme & Text Size" was a
// hundred-pixel card in a seven-hundred-pixel column, and all it said was that
// the controls had moved somewhere else.
//
// The risk in grouping settings behind tabs is losing work when you switch, so
// that is what most of these check.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StoreSettingsPage from "../pages/StoreSettingsPage";
import DisplayControls from "../components/DisplayControls";
import { THEMES } from "../utils/theme";

const noop = () => {};
const baseProps = () => ({
  storeInfo: { name: "Uzhavan Agro", gstNumber: "33ABCDE1234F1Z5" },
  setStoreInfo: vi.fn(),
  customers: [], items: [], invoices: [], users: [], activity: [],
  categories: [], companies: [], purchases: [], purchaseItems: [], purchaseCategories: [],
  otherExpenses: [], addActivity: noop, user: { role: "manager" },
  LocalBackupSection: () => <div className="card p-5"><h2>💾 Backup Settings</h2></div>,
  licenseStatus: { valid: true, status: "active", plan: "Lifetime", machineId: "M-1", expiryDate: null },
  onLicenseRenewed: noop,
  displayProps: {
    themes: THEMES, currentTheme: "dark_green", onPickTheme: vi.fn(),
    bgPattern: "none", bgGradient: "none", onPickPattern: vi.fn(), onPickGradient: vi.fn(),
    btnStyle: "solid", onPickBtnStyle: vi.fn(), accentMode: "normal", onPickAccentMode: vi.fn(),
  },
});

beforeEach(() => { try { localStorage.clear(); } catch { /* ignore */ } });

const shown = (title) => {
  const el = screen.queryByText(title);
  if (!el) return false;
  return !el.closest(".hidden");
};

describe("the sections", () => {
  it("offers four, and opens on the shop's own details", () => {
    render(<StoreSettingsPage {...baseProps()} />);
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent.trim());
    expect(tabs).toHaveLength(4);
    expect(tabs[0]).toMatch(/Shop/);
    expect(screen.getAllByRole("tab")[0].getAttribute("aria-selected")).toBe("true");
  });

  it("shows only the chosen section's cards", async () => {
    const user = userEvent.setup();
    render(<StoreSettingsPage {...baseProps()} />);
    expect(shown("🏪 Store Information")).toBe(true);
    expect(shown("📊 Dashboard Layout")).toBe(false);

    await user.click(screen.getByRole("tab", { name: /Appearance/ }));
    expect(shown("📊 Dashboard Layout")).toBe(true);
    expect(shown("🏪 Store Information")).toBe(false);
  });

  it("keeps Save reachable from every section", async () => {
    // The button lives in the sticky header, above the tabs. If it were inside
    // a section, edits made on one tab could not be saved from another.
    const user = userEvent.setup();
    render(<StoreSettingsPage {...baseProps()} />);
    for (const name of [/Appearance/, /Backup & Data/, /System/, /Shop/]) {
      await user.click(screen.getByRole("tab", { name }));
      expect(screen.getByRole("button", { name: /Save Settings/i })).toBeVisible();
    }
  });

  it("does not lose a typed edit when you change section and come back", async () => {
    // The whole hazard of tabbing a form. The cards are hidden with CSS and
    // the form state lives in the page, so the input keeps its value.
    const user = userEvent.setup();
    render(<StoreSettingsPage {...baseProps()} />);
    const field = screen.getByDisplayValue("Uzhavan Agro");
    await user.clear(field);
    await user.type(field, "New Shop Name");

    await user.click(screen.getByRole("tab", { name: /System/ }));
    await user.click(screen.getByRole("tab", { name: /Shop/ }));
    expect(screen.getByDisplayValue("New Shop Name")).toBeInTheDocument();
  });

  it("remembers the section per device", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<StoreSettingsPage {...baseProps()} />);
    await user.click(screen.getByRole("tab", { name: /Backup & Data/ }));
    unmount();

    render(<StoreSettingsPage {...baseProps()} />);
    expect(screen.getByRole("tab", { name: /Backup & Data/ }).getAttribute("aria-selected")).toBe("true");
  });

  it("falls back to the shop section when storage is unavailable", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("denied"); });
    expect(() => render(<StoreSettingsPage {...baseProps()} />)).not.toThrow();
    expect(screen.getAllByRole("tab")[0].getAttribute("aria-selected")).toBe("true");
    spy.mockRestore();
  });
});

describe("the appearance controls", () => {
  it("are the controls themselves, not a note about where they went", async () => {
    const user = userEvent.setup();
    render(<StoreSettingsPage {...baseProps()} />);
    await user.click(screen.getByRole("tab", { name: /Appearance/ }));
    const labels = screen.getAllByRole("radiogroup").map((g) => g.getAttribute("aria-label"));
    expect(labels).toEqual(expect.arrayContaining(["Theme", "Background pattern", "Background gradient", "Button style", "Accent mode"]));
  });

  it("report back, so a pick from Settings persists like one from the dock", async () => {
    const props = baseProps();
    const user = userEvent.setup();
    render(<StoreSettingsPage {...props} />);
    await user.click(screen.getByRole("tab", { name: /Appearance/ }));
    const grid = screen.getByRole("radiogroup", { name: "Background pattern" });
    await user.click(within(grid).getByRole("radio", { name: /Dots/ }));
    expect(props.displayProps.onPickPattern).toHaveBeenCalledWith("dots");
  });

  it("degrade to a pointer when the caller passes nothing", async () => {
    // Older callers that have not been given displayProps must not crash.
    const props = { ...baseProps(), displayProps: undefined };
    const user = userEvent.setup();
    render(<StoreSettingsPage {...props} />);
    await user.click(screen.getByRole("tab", { name: /Appearance/ }));
    // Both appearance cards fall back, so there are two pointers, not one.
    expect(screen.getAllByText(/palette button in the bottom-left/i).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole("radiogroup")).toHaveLength(0);
  });

  it("are one component, shared with the dock", () => {
    // If these ever became two copies they would drift. Rendering the shared
    // component directly must produce the same control set.
    render(<DisplayControls {...baseProps().displayProps} />);
    const labels = screen.getAllByRole("radiogroup").map((g) => g.getAttribute("aria-label"));
    expect(labels).toEqual(expect.arrayContaining(["Theme", "Background pattern", "Button style", "Accent mode"]));
  });
});
