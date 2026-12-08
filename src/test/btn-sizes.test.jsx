// ── Button sizes and variants ────────────────────────────────────────────────
// Reported from the backup table: the Restore button's label sat flush against
// its own border, with no padding at all.
//
// The cause was a missing key, not a styling choice. One call site asked for
// size="xs", Btn defined only sm/md/lg, and `sz[size]` was therefore undefined
// — so the literal string "undefined" was interpolated into the class list and
// the button rendered with NO padding and NO font size, inheriting the table's.
//
// A missing key must not produce an unstyled control, so these cover both the
// size that was missing and the fallback that stops the next one mattering.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Btn } from "../components/UIComponents";

const classesOf = (name) => screen.getByRole("button", { name }).className;

describe("every size a call site asks for", () => {
  it.each(["xs", "sm", "md", "lg"])("%s has padding and a font size", (size) => {
    render(<Btn size={size}>Restore</Btn>);
    const cls = classesOf("Restore");
    expect(cls, `size=${size}`).toMatch(/\bpx-/);
    expect(cls, `size=${size}`).toMatch(/\bpy-/);
    expect(cls, `size=${size}`).toMatch(/text-/);
  });

  it("never interpolates undefined into the class list", () => {
    // The actual failure mode. "undefined" in a class list is invisible in
    // review and silently strips the whole size.
    render(<Btn size="xs">Restore</Btn>);
    expect(classesOf("Restore")).not.toMatch(/undefined/);
  });

  it("xs is smaller than sm, so the table row stays compact", () => {
    const { unmount } = render(<Btn size="xs">A</Btn>);
    const xs = classesOf("A");
    unmount();
    render(<Btn size="sm">B</Btn>);
    const sm = classesOf("B");
    expect(xs).not.toBe(sm);
    expect(xs).toMatch(/px-2\.5/);
  });
});

describe("unknown values degrade to an ordinary button", () => {
  it("an unrecognised size falls back instead of rendering unstyled", () => {
    render(<Btn size="enormous">Restore</Btn>);
    const cls = classesOf("Restore");
    expect(cls).not.toMatch(/undefined/);
    expect(cls).toMatch(/\bpx-/);
  });

  it("an unrecognised variant falls back too", () => {
    render(<Btn variant="chartreuse">Restore</Btn>);
    const cls = classesOf("Restore");
    expect(cls).not.toMatch(/undefined/);
    expect(cls).toMatch(/bg-/);
  });

  it("still honours a real variant", () => {
    render(<Btn variant="danger">Delete</Btn>);
    expect(classesOf("Delete")).toMatch(/red/);
  });
});
