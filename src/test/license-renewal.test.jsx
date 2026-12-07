// ── Renewing a licence before it locks ────────────────────────────────────────
// The gap this closes: the activation screen only renders when the licence is
// already INVALID, so the only moment a renewal key could be entered was after
// the shop had been locked out — the exact situation the expiry warning exists
// to prevent. A shopkeeper who saw the warning, rang for a key and received it
// had nowhere to put it.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LicenseRenewal from "../components/LicenseRenewal";

const DAY = 86400000;
const activate = vi.fn();

beforeEach(() => {
  activate.mockReset();
  window.electronAPI = { license: { activate, check: vi.fn() } };
  // navigator.clipboard is left alone: userEvent.setup() installs its own
  // getter-only stub, and assigning over it throws from the second test on.
  // The component reaches it through optional chaining regardless.
});

const active = (over = {}) => ({
  valid: true,
  status: "active",
  plan: "Annual",
  machineId: "D807-EDDF-0D73-06CF",
  expiryDate: new Date(Date.now() + 40 * DAY).toISOString(),
  ...over,
});

const show = (status, props = {}) =>
  render(<LicenseRenewal status={status} storeName="Agri Store" {...props} />);

describe("what it shows", () => {
  it("states the plan, the expiry and how long is left", () => {
    show(active({ expiryDate: new Date(Date.now() + 3 * DAY).toISOString() }));
    const panel = screen.getByRole("region", { name: /licence/i });
    expect(panel).toHaveTextContent("Annual");
    expect(panel).toHaveTextContent(/3 days left/i);
  });

  it("says Never rather than a date for a lifetime licence", () => {
    show(active({ plan: "Lifetime", expiryDate: null }));
    const panel = screen.getByRole("region", { name: /licence/i });
    expect(panel).toHaveTextContent("Never");
    expect(panel).toHaveTextContent(/Lifetime/);
  });

  it("carries the machine ID in full, because that is what support needs", () => {
    show(active());
    // Not truncated here, unlike the banner: there is room, and this is the
    // screen somebody is on precisely to send it.
    expect(screen.getByText("D807-EDDF-0D73-06CF")).toBeInTheDocument();
  });

  it("escalates as the deadline approaches", () => {
    const tone = () => document.querySelector("[data-tone]").getAttribute("data-tone");
    const { unmount } = show(active({ expiryDate: new Date(Date.now() + 40 * DAY).toISOString() }));
    expect(tone()).toBe("ok");
    unmount();
    const soon = show(active({ expiryDate: new Date(Date.now() + 2 * DAY).toISOString() }));
    expect(tone()).toBe("soon");
    soon.unmount();
    show(active({ expiryDate: new Date(Date.now() - DAY).toISOString() }));
    expect(tone()).toBe("expired");
  });

  it("is available while the licence is still VALID", () => {
    // The whole point. If this only appeared once expired it would be the
    // activation screen again.
    show(active({ expiryDate: new Date(Date.now() + 200 * DAY).toISOString() }));
    expect(screen.getByRole("button", { name: /apply renewal key/i })).toBeInTheDocument();
  });

  it("stays hidden where there is no licence service to talk to", () => {
    window.electronAPI = undefined;
    const { container } = show(active());
    expect(container).toBeEmptyDOMElement();
  });

  it("stays hidden in browser mode", () => {
    const { container } = show({ valid: true, status: "browser_mode" });
    expect(container).toBeEmptyDOMElement();
  });
});

describe("applying a key", () => {
  it("refuses to submit an empty field", () => {
    show(active());
    expect(screen.getByRole("button", { name: /apply renewal key/i })).toBeDisabled();
    expect(activate).not.toHaveBeenCalled();
  });

  it("sends the trimmed key and the store name", async () => {
    activate.mockResolvedValue({ success: true });
    const user = userEvent.setup();
    show(active());
    await user.type(screen.getByLabelText(/renewal key/i), "  AGRI2.abc.def  ");
    await user.click(screen.getByRole("button", { name: /apply renewal key/i }));
    await waitFor(() => expect(activate).toHaveBeenCalledWith("AGRI2.abc.def", "Agri Store"));
  });

  it("re-reads the licence afterwards, so the figures stop showing the old key", async () => {
    // Without this the panel still shows the previous expiry and the expiry
    // banner stays up, which reads as the key having been rejected.
    activate.mockResolvedValue({ success: true });
    const onRenewed = vi.fn();
    const user = userEvent.setup();
    show(active(), { onRenewed });
    await user.type(screen.getByLabelText(/renewal key/i), "AGRI2.k");
    await user.click(screen.getByRole("button", { name: /apply renewal key/i }));
    await waitFor(() => expect(onRenewed).toHaveBeenCalled());
  });

  it("clears the field once the key is accepted", async () => {
    activate.mockResolvedValue({ success: true });
    const user = userEvent.setup();
    show(active());
    const field = screen.getByLabelText(/renewal key/i);
    await user.type(field, "AGRI2.k");
    await user.click(screen.getByRole("button", { name: /apply renewal key/i }));
    await waitFor(() => expect(field).toHaveValue(""));
    expect(screen.getByText(/licence updated/i)).toBeInTheDocument();
  });

  it("shows the service's own words when a key is rejected", async () => {
    // The backend names the machine when a key was cut for a different
    // computer — replacing that with a generic message would throw away the
    // one detail that tells support what went wrong.
    activate.mockResolvedValue({
      success: false,
      error: "License key is not valid for this computer. Please contact support.\n\nYour Machine ID: AAAA-BBBB",
    });
    const user = userEvent.setup();
    show(active());
    await user.type(screen.getByLabelText(/renewal key/i), "AGRI2.wrong");
    await user.click(screen.getByRole("button", { name: /apply renewal key/i }));
    expect(await screen.findByText(/not valid for this computer/i)).toBeInTheDocument();
    expect(screen.getByText(/AAAA-BBBB/)).toBeInTheDocument();
  });

  it("does not claim success when the key was refused", async () => {
    activate.mockResolvedValue({ success: false, error: "This license key has expired." });
    const onRenewed = vi.fn();
    const user = userEvent.setup();
    show(active(), { onRenewed });
    await user.type(screen.getByLabelText(/renewal key/i), "AGRI2.old");
    await user.click(screen.getByRole("button", { name: /apply renewal key/i }));
    await screen.findByText(/has expired/i);
    expect(screen.queryByText(/licence updated/i)).not.toBeInTheDocument();
    expect(onRenewed).not.toHaveBeenCalled();
    // and the key stays in the box so it can be corrected, not retyped
    expect(screen.getByLabelText(/renewal key/i)).toHaveValue("AGRI2.old");
  });

  it("survives the licence service throwing", async () => {
    activate.mockRejectedValue(new Error("channel closed"));
    const user = userEvent.setup();
    show(active());
    await user.type(screen.getByLabelText(/renewal key/i), "AGRI2.k");
    await user.click(screen.getByRole("button", { name: /apply renewal key/i }));
    expect(await screen.findByText(/channel closed/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /apply renewal key/i })).not.toBeDisabled();
  });
});
