/**
 * The two controls that moved out of Store Settings, and the password reveal
 * that stopped being an emoji.
 *
 * These are small components, but all three are on the paths a user hits
 * before they can do anything else — the dock is on every page, the toggle is
 * on the only screen you can reach while signed out — so a crash in any of
 * them is a crash in the whole app rather than in one feature.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import DisplayDock from '../components/DisplayDock';
import LoginPage from '../pages/LoginPage';

const THEMES = {
  dark_green: {
    name: '🌿 Forest Green', cardBg: 'rgba(20,40,20,.85)', cardBorder: 'rgba(34,197,94,.2)',
    accentFrom: '#34d399', focusRing: 'rgba(16,185,129,.25)', btnFrom: '#04865d',
    btnTo: '#065f46', textPrimary: '#d1fae5',
  },
  dark_blue: {
    name: '🌊 Ocean Blue', cardBg: 'rgba(15,23,42,.88)', cardBorder: 'rgba(59,130,246,.2)',
    accentFrom: '#38bdf8', focusRing: 'rgba(56,189,248,.25)', btnFrom: '#2563eb',
    btnTo: '#1e40af', textPrimary: '#e0f2fe',
  },
};

beforeEach(() => {
  // useFontScale reads localStorage on mount; the shared mock returns a vi.fn()
  // whose default is undefined, which the hook treats as "no preference".
  localStorage.getItem.mockReturnValue(null);
});

describe('DisplayDock', () => {
  it('stays collapsed to a single button until it is opened', () => {
    render(<DisplayDock themes={THEMES} currentTheme="dark_green" onPickTheme={() => {}} />);
    expect(screen.getByRole('button', { name: /display settings/i })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers every theme and reports the one in use', () => {
    render(<DisplayDock themes={THEMES} currentTheme="dark_blue" onPickTheme={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /display settings/i }));

    // Scoped to the theme group: the dock also carries backdrop and
    // button-style radiogroups, and an unscoped count would silently track
    // whatever else gets added rather than asserting every theme is offered.
    const swatches = screen.getAllByRole('radio').filter((b) => b.closest('[aria-label="Theme"]'));
    expect(swatches).toHaveLength(Object.keys(THEMES).length);
    // The active theme is announced, not just outlined — the outline is drawn
    // in the theme's own colours and can be very low contrast on its own.
    expect(screen.getByRole('radio', { name: /Ocean Blue/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Forest Green/ })).not.toBeChecked();
  });

  it('reports the picked theme to the app', () => {
    const onPickTheme = vi.fn();
    render(<DisplayDock themes={THEMES} currentTheme="dark_green" onPickTheme={onPickTheme} />);
    fireEvent.click(screen.getByRole('button', { name: /display settings/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Ocean Blue/ }));
    expect(onPickTheme).toHaveBeenCalledWith('dark_blue');
  });

  it('carries the text size control, so staff can reach it too', () => {
    render(<DisplayDock themes={THEMES} currentTheme="dark_green" onPickTheme={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /display settings/i }));

    expect(screen.getByText('100%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /increase text size/i }));
    expect(screen.getByText('105%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /decrease text size/i }));
    expect(screen.getByText('100%')).toBeInTheDocument();
  });
});

describe('LoginPage password reveal', () => {
  const renderLogin = () => render(<LoginPage onLogin={() => {}} users={[]} storeName="Test Store" />);

  it('hides the password until the toggle is pressed', () => {
    renderLogin();
    const field = screen.getByPlaceholderText('Enter password');
    expect(field).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(field).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: /hide password/i }));
    expect(field).toHaveAttribute('type', 'password');
  });

  it('leaves room for the reveal button so the password is not hidden under it', () => {
    // The button floats over the right-hand end of the field. Without the
    // reserved column the last characters render underneath the icon — in
    // exactly the state you pressed it to read them.
    renderLogin();
    // The exact step tracks the field's size prop (pr-11 at md, pr-12 at lg),
    // so this asserts that SOME right reservation is present rather than
    // pinning a number that legitimately changes with the field.
    expect(screen.getByPlaceholderText('Enter password').className).toMatch(/\bpr-(?:11|12|14)\b/);
  });

  it('centres the button on the input rather than on the whole field group', () => {
    // jsdom has no layout, so this pins the STRUCTURE that makes the centring
    // correct: the button must live inside the input's own positioned wrapper.
    // Positioned against the group instead, it needed a hardcoded px offset to
    // clear the label — which left it sitting low, and drifted further at every
    // step of the A-/A+ control, because the label is in rem and the offset was
    // not.
    renderLogin();
    const input = screen.getByPlaceholderText('Enter password');
    const toggle = screen.getByRole('button', { name: /show password/i });
    const wrapper = input.parentElement;

    expect(wrapper).toHaveClass('relative');
    expect(wrapper).toContainElement(toggle);
    // No hardcoded vertical offset anywhere on the button.
    expect(toggle.className).not.toMatch(/\btop-\[/);
  });

  it('exposes its state to assistive tech rather than only as a picture', () => {
    // The emoji pair it replaced (👁️ / 🙈) said nothing at all to a screen
    // reader, and nothing reliable to anyone whose platform font draws them
    // differently.
    renderLogin();
    const toggle = screen.getByRole('button', { name: /show password/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: /hide password/i })).toHaveAttribute('aria-pressed', 'true');
  });
});
