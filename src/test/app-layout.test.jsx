/**
 * The app shell's width behaviour.
 *
 * jsdom cannot lay out, so this pins the single class that makes the shell
 * able to shrink. That class is easy to drop in a refactor and the damage is
 * invisible until someone opens the app on a narrow window.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const APP = readFileSync(join(__dirname, '..', 'App.jsx'), 'utf8');

describe('app shell can shrink to its window', () => {
  it('keeps min-w-0 on the content column beside the fixed sidebar', () => {
    // A flex item defaults to min-width:auto, so it refuses to shrink below
    // its own content's min-content width. Without min-w-0 one wide toolbar on
    // the Invoices page made this column 877px inside an 800px slot and the
    // WHOLE page scrolled sideways — measured at 1024x700, which is the app's
    // own configured minimum window size (electron/main.cjs).
    const m = APP.match(/className="ml-56 flex-1[^"]*"/);
    expect(m, 'the content column beside the sidebar').not.toBeNull();
    expect(m[0]).toMatch(/\bmin-w-0\b/);
  });

  it('still offsets the content by the sidebar width', () => {
    // The sidebar is position:fixed, so it occupies no space in the flex row;
    // the margin is what keeps the content clear of it.
    const m = APP.match(/className="ml-56 flex-1[^"]*"/);
    expect(m[0]).toMatch(/\bml-56\b/);
  });
});
