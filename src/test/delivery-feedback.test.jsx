// ── Marking a delivery says so ───────────────────────────────────────────────
// Reported from the invoice document: tapping a line's Pending pill changed
// its colour and nothing else. On a four-line invoice that is four taps with
// no acknowledgement that any of them registered — and the shopkeeper is
// usually looking at the customer, not the screen, while doing it.
//
// Deliberately a toast and not the full-screen TransactionSuccess. That one
// is reserved for events that move money and leave a document to quote later;
// its own notes work out why, and deliveries are the exact case it warns
// about — four two-second overlays to tick off one invoice is eight seconds
// of blocked counter.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import InvoicesPage from "../pages/InvoicesPage";

const toasts = [];
vi.mock("../components/UIComponents", async () => {
  const actual = await vi.importActual("../components/UIComponents");
  return { ...actual, useToast: () => (msg, type) => toasts.push({ msg, type }) };
});

const invoice = (items) => ({
  id: "INV-213", customerName: "Ramachanthiran", customerId: "c1",
  date: "2026-05-21", total: 10480, paid: 5000, status: "partial",
  items: items.map((o, i) => ({ name: o.name, qty: 1, price: 100, discount: 0, cgst: 0, sgst: 0, delivered: !!o.delivered, ...o })),
});

const setup = (items) => {
  const inv = invoice(items);
  const setInvoices = vi.fn();
  const props = {
    invoices: [inv], setInvoices,
    customers: [{ id: "c1", name: "Ramachanthiran" }], items: [], setItems: vi.fn(),
    storeInfo: { name: "Shop" }, addActivity: vi.fn(), user: { role: "manager" },
    setCustomers: vi.fn(),
    // Straight to the document view — the screen the pill was reported from.
    // invItems is the draft-form state the page destructures unconditionally.
    invoiceState: { view: "detail", selected: inv, custId: "c1", invItems: [] },
    setInvoiceState: vi.fn(),
  };
  render(<InvoicesPage {...props} />);
  return props;
};

beforeEach(() => { toasts.length = 0; });

describe("the delivery pill", () => {
  it("confirms the item when it is marked delivered", async () => {
    const user = userEvent.setup();
    setup([{ name: "PULSE COMPLEX" }, { name: "UREA MFL" }]);
    const pill = (await screen.findAllByText("Pending"))[0];
    await user.click(pill);
    await waitFor(() => expect(toasts.length).toBeGreaterThan(0));
    expect(toasts[0].msg).toMatch(/PULSE COMPLEX/);
    expect(toasts[0].type).toBe("success");
  });

  it("says so when that was the LAST pending line", async () => {
    // The thing the customer is actually waiting to hear.
    const user = userEvent.setup();
    setup([{ name: "PULSE COMPLEX", delivered: true }, { name: "UREA MFL" }]);
    await user.click((await screen.findAllByText("Pending"))[0]);
    await waitFor(() => expect(toasts.length).toBeGreaterThan(0));
    expect(toasts[0].msg).toMatch(/All items delivered/i);
    expect(toasts[0].msg).toMatch(/INV-213/);
  });

  it("does not celebrate when a delivery is taken BACK", async () => {
    const user = userEvent.setup();
    setup([{ name: "PULSE COMPLEX", delivered: true }]);
    await user.click((await screen.findAllByText(/Delivered/))[0]);
    await waitFor(() => expect(toasts.length).toBeGreaterThan(0));
    expect(toasts[0].type).toBe("warning");
    expect(toasts[0].msg).toMatch(/pending/i);
  });

  it("records when it was delivered, for the challan", async () => {
    // The inline toggle this replaced never set deliveredAt, so a line ticked
    // from the document had no delivery time on the printed challan.
    const user = userEvent.setup();
    const props = setup([{ name: "PULSE COMPLEX" }]);
    await user.click((await screen.findAllByText("Pending"))[0]);
    await waitFor(() => expect(props.setInvoices).toHaveBeenCalled());
    const updater = props.setInvoices.mock.calls.at(-1)[0];
    const next = typeof updater === "function" ? updater([invoice([{ name: "PULSE COMPLEX" }])]) : updater;
    expect(next[0].items[0].delivered).toBe(true);
    expect(next[0].items[0].deliveredAt).toBeTruthy();
  });
});
