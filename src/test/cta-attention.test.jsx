// ── Attention on the primary action ──────────────────────────────────────────
// "Create invoice" is the thing the counter reaches for all day, so it earns
// a nudge. The question was which kind.
//
// Not a pulse, a bounce or a glow loop: this button is on screen for the whole
// working day, and anything moving continuously in peripheral vision stops
// being a signal within the hour and is an irritation for the rest of it. A
// sheen rests for six seconds and sweeps for one — far enough apart that the
// eye catches it as an event rather than reading it as texture.
//
// Measured in the app: sampling the sweep's offset every 250ms for 2.5s caught
// it at rest in eight samples and mid-sweep in two.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import fs from "fs";
import { NewInvoiceButton } from "../components/HeaderTools";

const css = fs.readFileSync("src/index.css", "utf8");
const sheen = css.slice(css.indexOf(".cta-attention::after"), css.indexOf("@keyframes cta-sheen"));
const frames = css.slice(css.indexOf("@keyframes cta-sheen"), css.indexOf("@keyframes cta-sheen") + 160);

describe("the kind of attention it asks for", () => {
  it("rests far longer than it moves", () => {
    // The whole argument. A sweep that occupied most of the cycle would be
    // continuous motion wearing a different name.
    const [, restPct] = frames.match(/0%,\s*(\d+)%/) || [];
    expect(Number(restPct), "rest phase").toBeGreaterThanOrEqual(75);
    const [, seconds] = sheen.match(/animation:\s*cta-sheen\s+(\d+)s/) || [];
    expect(Number(seconds), "cycle length").toBeGreaterThanOrEqual(5);
  });

  it("travels across and off, rather than pulsing in place", () => {
    expect(frames).toMatch(/left:\s*-?\d+%/);
    expect(frames).toMatch(/left:\s*1\d\d%/);        // ends past the far edge
    expect(sheen).not.toMatch(/scale|translateY|opacity:\s*0\.\d+\s*;\s*}/);
  });

  it("is clipped to the button's own shape", () => {
    // Without overflow:hidden the highlight runs out past the rounded corners
    // and across whatever sits beside it in the header.
    const host = css.slice(css.indexOf(".cta-attention {"), css.indexOf(".cta-attention::after"));
    expect(host).toMatch(/overflow:\s*hidden/);
    expect(host).toMatch(/position:\s*relative/);
  });
});

describe("it knows when to be quiet", () => {
  it("stops on a disabled button, which is not asking to be pressed", () => {
    expect(css).toMatch(/\.cta-attention:disabled::after\s*\{[^}]*animation:\s*none/);
  });

  it("holds still for anyone who asked for less motion", () => {
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf(".cta-attention")));
    expect(reduced.slice(0, 160)).toMatch(/\.cta-attention::after\s*\{[^}]*animation:\s*none/);
  });

  it("is not printed", () => {
    const print = css.slice(css.indexOf("@media print", css.indexOf(".cta-attention")));
    expect(print.slice(0, 120)).toMatch(/\.cta-attention::after\s*\{\s*display:\s*none/);
  });

  it("never swallows a click meant for the button", () => {
    expect(sheen).toMatch(/pointer-events:\s*none/);
  });
});

describe("the button still works", () => {
  it("carries the effect and still fires", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    let called = null;
    render(<NewInvoiceButton onNewInvoice={(b2b) => { called = b2b; }} />);
    const btn = screen.getByRole("button");
    expect(btn.className).toMatch(/\bcta-attention\b/);
    await user.click(btn);
    expect(called).toBe(false);          // the header raises B2C
  });
});
