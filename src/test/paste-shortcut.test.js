/**
 * The paste hint after a WhatsApp share.
 *
 * The PDF is put on the clipboard because WhatsApp has no way for another
 * application to attach a file — wa.me carries text only. So the whole
 * feature rests on one instruction landing: press the paste key. On a Mac
 * that toast said "Ctrl+V", which does nothing, and the share read as broken
 * while the PDF sat on the clipboard the entire time.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { pasteShortcut } from '../utils/share';

const setPlatform = (platform) => {
  window.electronAPI = { ...(window.electronAPI || {}), isElectron: true, platform };
};

afterEach(() => { delete window.electronAPI; });

describe('pasteShortcut', () => {
  it('names the Command key on a Mac', () => {
    setPlatform('darwin');
    expect(pasteShortcut()).toBe('⌘V');
  });

  it('names Ctrl on Windows, where the app ships', () => {
    setPlatform('win32');
    expect(pasteShortcut()).toBe('Ctrl+V');
  });

  it('names Ctrl on Linux', () => {
    setPlatform('linux');
    expect(pasteShortcut()).toBe('Ctrl+V');
  });

  it('falls back to Ctrl when the platform is unknown', () => {
    // Better to be wrong on an unidentified platform than to tell a Windows
    // user about a key their keyboard does not have.
    setPlatform(undefined);
    expect(pasteShortcut()).toBe('Ctrl+V');
  });

  it('works in a browser, where there is no electronAPI at all', () => {
    expect(() => pasteShortcut()).not.toThrow();
    expect(pasteShortcut()).toMatch(/V$/);
  });
});
