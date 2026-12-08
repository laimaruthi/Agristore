// ── The store name on the stamp ──────────────────────────────────────────────
// It belongs there: a struck PAID mark carries the shop's name around its
// rim, which is what makes it the shop's mark rather than a graphic.
//
// What was wrong is that it did not fit. The arc is a semicircle of radius
// 68 — 213.7 units of path — and SVG neither wraps nor shrinks text on a
// path: it runs off both ends. Measured in the app, "UZHAVAN AGRO CENTER"
// came to 234.3 units, so the stamp read "ZHAVAN AGRO CENTE", losing a letter
// at each end. On a document whose whole point is to carry the shop's name as
// a mark of authority, a truncated name is worse than none.

import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import PaidStamp from "../components/PaidStamp";

const stamp = (storeName) =>
  render(<PaidStamp total={100} paid={100} date="2026-04-25" storeName={storeName} />);

const arcPath = (c) => c.querySelector("textPath");

describe("a name that fits the arc", () => {
  it("is left alone", () => {
    // Short names must not be stretched to fill the rim.
    const { container } = stamp("RAJU AGRO");
    const tp = arcPath(container);
    expect(tp.textContent).toBe("RAJU AGRO");
    expect(tp.getAttribute("textLength")).toBeNull();
  });
});

describe("a name that does not fit", () => {
  it("is compressed onto the path instead of running off it", () => {
    const { container } = stamp("UZHAVAN AGRO CENTER");
    const tp = arcPath(container);
    const len = Number(tp.getAttribute("textLength"));
    expect(len).toBeGreaterThan(0);
    expect(len).toBeLessThanOrEqual(213.7);          // the arc's own length
    expect(tp.getAttribute("lengthAdjust")).toBe("spacingAndGlyphs");
  });

  it("keeps every letter, including the first and last", () => {
    // The actual complaint: a stamp reading ZHAVAN AGRO CENTE.
    const { container } = stamp("UZHAVAN AGRO CENTER");
    const text = arcPath(container).textContent;
    expect(text.startsWith("U")).toBe(true);
    expect(text.endsWith("R")).toBe(true);
    expect(text).toBe("UZHAVAN AGRO CENTER");
  });

  it("handles a very long name without giving up on the arc", () => {
    const { container } = stamp("SRI VENKATESHWARA AGRI TRADERS AND SEEDS");
    const tp = arcPath(container);
    expect(Number(tp.getAttribute("textLength"))).toBeLessThanOrEqual(213.7);
    expect(tp.textContent.length).toBeLessThanOrEqual(26);   // trimmed, not wrapped
  });
});

describe("the stamp still only appears when it is true", () => {
  it("is not struck on a bill with money still owing", () => {
    const { container } = render(<PaidStamp total={1000} paid={800} storeName="RAJU AGRO" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders without a store name at all", () => {
    const { container } = render(<PaidStamp total={100} paid={100} />);
    expect(container.querySelector(".paid-stamp")).toBeTruthy();
    expect(arcPath(container)).toBeNull();
  });
});
