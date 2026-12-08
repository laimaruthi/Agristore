// ── Status pills ─────────────────────────────────────────────────────────────
// Reported from the invoice list: the "📦 Delivered" pill was breaking between
// the emoji and the word, so it stood two lines tall beside the single-line
// "✓ Paid" above it, and both pills stretched the full width of the status
// column instead of hugging their labels.
//
// Two causes in one cell. The badges are stacked in a `flex flex-col`, where
// the default align-items:stretch makes every child fill the cross axis — so
// a one-word status rendered as a wide bar. And with nothing stopping it, the
// longer label wrapped inside that bar.
//
// jsdom has no layout engine, so these assert the two declarations that decide
// it rather than measuring pixels. Measured in the real app after the fix:
// one line each, 20px tall, 55/86/78px wide inside a 118px column.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "../components/UIComponents";

const classesOf = (text) => screen.getByText(text).className;

describe("a status pill", () => {
  it("never breaks its label across lines", () => {
    render(<Badge color="green">📦 Delivered</Badge>);
    expect(classesOf("📦 Delivered")).toMatch(/\bwhitespace-nowrap\b/);
  });

  it("hugs its label instead of filling a stacked column", () => {
    // w-fit is what opts out of align-items:stretch. Without it the pill is
    // as wide as the table cell no matter how short the word.
    render(<Badge color="green">✓ Paid</Badge>);
    expect(classesOf("✓ Paid")).toMatch(/\bw-fit\b/);
  });

  it("lays its glyph beside the text rather than relying on a space", () => {
    render(<Badge color="red">📦 Pending</Badge>);
    const cls = classesOf("📦 Pending");
    expect(cls).toMatch(/\binline-flex\b/);
    expect(cls).toMatch(/\bitems-center\b/);
  });

  it("still carries its colour", () => {
    render(<Badge color="yellow">📦 Partial</Badge>);
    expect(classesOf("📦 Partial")).toMatch(/\bbadge-yellow\b/);
  });

  it("defaults to grey when no colour is given", () => {
    render(<Badge>Draft</Badge>);
    expect(classesOf("Draft")).toMatch(/\bbadge-gray\b/);
  });
});
