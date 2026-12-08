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

describe("the section switcher holds up at every text size", () => {
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const over = (fg, a, bg) => [0, 1, 2].map((i) => a * fg[i] + (1 - a) * bg[i]);
  const WHITE = [255, 255, 255];

  it("does not dim the active tab's hint", async () => {
    // Measured: every theme's button colour only just clears 4.5:1 with SOLID
    // white — the lightest is 4.59:1 — so a 70% white hint landed at 3.05:1
    // and failed on twelve of the fifteen themes. Hierarchy comes from size
    // and weight here, which costs no contrast at all.
    const user = userEvent.setup();
    render(<StoreSettingsPage {...baseProps()} />);
    const active = screen.getAllByRole("tab").find((t) => t.getAttribute("aria-selected") === "true");
    const hint = active.querySelector("span");
    expect(hint.className).toMatch(/\btext-white\b/);
    expect(hint.className).not.toMatch(/text-white\/\d/);
    await user.click(screen.getByRole("tab", { name: /System/ }));
    const nowActive = screen.getAllByRole("tab").find((t) => t.getAttribute("aria-selected") === "true");
    expect(nowActive.querySelector("span").className).not.toMatch(/text-white\/\d/);
  });

  it("solid white is the only choice that passes on every theme", () => {
    // The arithmetic behind the rule above, so a future "just dim it a bit"
    // has to argue with a number.
    let dimFails = 0;
    for (const t of Object.values(THEMES)) {
      const bg = hex(t.btnFrom);
      expect(contrast(WHITE, bg)).toBeGreaterThanOrEqual(4.5);
      if (contrast(over(WHITE, 0.7, bg), bg) < 4.5) dimFails++;
    }
    expect(dimFails).toBeGreaterThan(0);
  });

  it("wraps rather than hiding a tab behind a sideways scroll", () => {
    // At the app's 140% text size the four tabs no longer fit on one line.
    // A horizontal scroller hides "System" with no affordance — on the very
    // setting chosen by the person least able to go hunting for it.
    render(<StoreSettingsPage {...baseProps()} />);
    const bar = screen.getByRole("tablist");
    expect(bar.className).toMatch(/flex-wrap/);
    expect(bar.className).not.toMatch(/overflow-x-auto/);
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
