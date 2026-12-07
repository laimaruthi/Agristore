/**
 * Login Page - Local authentication (100% Offline)
 */
import { useState } from "react";
import { Input, Btn } from "../components/UIComponents";
import { Icon } from "../components/Icon";
import Alert from "../components/Alert";
import { loginLocal, createDefaultAdmin } from "../services/localAuth";
import riceIcon from "../assets/sheaf-of-rice.png";
import FarmScene from "../components/FarmScene";

const DEFAULT_STORE_NAME = "Agri Store";

/**
 * Show / hide password.
 *
 * This was a pair of emoji (👁️ / 🙈). Emoji are pictures from the platform's
 * own font: they ignore the theme's text colour entirely, land at a different
 * size and baseline on every machine, and the two faces look like unrelated
 * images rather than one control in two states. It is now a drawn eye in
 * currentColor, which takes the theme like everything else and is the same
 * size on every machine.
 */
function PasswordToggle({ shown, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      // No positioning of its own: Input's `adornment` slot centres it on the
      // field. It only sets its own 36px hit target, which is larger than the
      // 18px glyph so the control is comfortably tappable.
      className="w-10 h-10 flex items-center justify-center rounded-lg
                 t-muted hover:t-secondary transition-all duration-200 hover:scale-110 active:scale-95
                 focus-visible:outline-none"
      aria-label={shown ? "Hide password" : "Show password"}
      aria-pressed={shown}
      title={shown ? "Hide password" : "Show password"}
    >
      {/* Both glyphs are stacked in one 18px box and cross-faded, rather than
          one glyph with a bar drawn across it: the bar had to be rotated about
          its own end to animate its length, which swung it clear of the eye
          entirely. Two real icons have no geometry to get wrong, and the
          scale on the outgoing one still gives the press something to do. */}
      <span className="pw-eye" data-shown={shown ? "yes" : "no"}>
        <Icon name="eye" size={20} className="pw-icon pw-icon-open" />
        <Icon name="eyeOff" size={20} className="pw-icon pw-icon-shut" />
      </span>
    </button>
  );
}

export default function LoginPage({ onLogin, users, storeName }) {
  // "Remember me" stores the EMAIL and nothing else.
  //
  // Not the password, and not a token that stands in for one. This is a till
  // in a shop: the machine is shared, it is often left unlocked, and the thing
  // being protected is the whole ledger. Saving a credential to skip typing
  // one would hand the app to whoever walks up to the counter next. Typing a
  // password is the only part of signing in that proves who you are, so it is
  // the one part that cannot be remembered.
  //
  // Per-device (localStorage) because it describes this machine's usual
  // operator, not the store.
  const REMEMBER_KEY = "agristore_remember_email";
  const remembered = (() => {
    try { return localStorage.getItem(REMEMBER_KEY) || ""; } catch { return ""; }
  })();

  // Guarded like the read above. `typeof localStorage !== 'undefined'` only
  // proves the object EXISTS — a private window or a browser set to block site
  // data still throws on access, and an unguarded read here took the whole
  // sign-in page down with it.
  const isFirstRun = (() => {
    try { return !localStorage.getItem("agristore_has_logged_in"); } catch { return false; }
  })();

  const [email, setEmail] = useState(remembered);
  const [remember, setRemember] = useState(Boolean(remembered));
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handle = async () => {
    if (!email.trim() || !password.trim()) {
      setError("Please enter your email and password.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await createDefaultAdmin();
      const user = await loginLocal(email.trim(), password);
      // Written only after the credentials checked out: remembering an address
      // that does not work would pre-fill a wrong value forever.
      try {
        if (remember) localStorage.setItem(REMEMBER_KEY, email.trim());
        else localStorage.removeItem(REMEMBER_KEY);
      } catch { /* storage unavailable — sign-in still succeeds */ }
      // Mark that someone has successfully logged in at least once,
      // so the "First time? Default admin" hint is hidden on future visits.
      try { localStorage.setItem('agristore_has_logged_in', '1'); } catch { /* ignore */ }
      onLogin(user);
    } catch (err) {
      setError(err.message || "Login failed.");
    } finally {
      setLoading(false);
    }
  };

  const displayName = storeName || DEFAULT_STORE_NAME;

  return (
    // FarmScene IS the page root: the sign-in card is small and the window is
    // not, so the rest of the screen is a field — swaying wheat, rolling land,
    // drifting cloud and seed, all leaning as the pointer moves across it.
    // Decoration only; see components/FarmScene.jsx.
    <FarmScene className="p-4">
      {/* The card rises into place once; the fields follow it in sequence, so
          the eye lands on the store name before the form. Every one of these
          is disabled wholesale by the prefers-reduced-motion block in
          index.css. */}
      <div className="card w-full max-w-md p-10 anim-rise">
        <div className="text-center mb-8">
          <div className="w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg bg-emerald-500/10 ring-1 ring-emerald-400/20 p-2.5 anim-pop">
            <img src={riceIcon} alt="AgriStore" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-3xl font-bold page-title anim-rise" style={{ animationDelay: "60ms" }}>{displayName}</h1>
          <p className="text-emerald-400/60 text-base mt-1.5 anim-rise" style={{ animationDelay: "110ms" }}>Inventory Management</p>
        </div>
        <div className="space-y-5">
          <div className="anim-rise" style={{ animationDelay: "160ms" }}>
            <Input label="Email" type="email" size="lg" placeholder="Enter email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="anim-rise" style={{ animationDelay: "210ms" }}>
            {/* pr-11 reserves the reveal button's column. Without it a long
                password runs underneath the icon and the last characters are
                unreadable in exactly the state you pressed it to read them.
                It tracks the size prop: a bigger field needs a wider gap. */}
            <Input label="Password" type={showPassword ? "text" : "password"} size="lg" placeholder="Enter password" value={password}
              className="pr-12"
              adornment={<PasswordToggle shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
              onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !loading && handle()} />
          </div>
          <div className="anim-rise" style={{ animationDelay: "235ms" }}>
            <label className="flex items-center gap-2.5 cursor-pointer select-none w-fit">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="accent-emerald-500 w-4 h-4"
              />
              <span className="text-sm text-emerald-400/70">Remember me</span>
            </label>
          </div>
          {error && <Alert variant="error">{error}</Alert>}
          <div className="anim-rise" style={{ animationDelay: "260ms" }}>
            <Btn onClick={handle} className="w-full py-3.5 text-base" size="lg" disabled={loading}>
              {loading ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <span className="spinner-ring" aria-hidden="true" />
                  Signing in…
                </span>
              ) : "Sign In"}
            </Btn>
          </div>
          {/* Show default-admin hint only until the first successful login.
              Once a user has logged in even once, this never shows again. */}
          {isFirstRun && (
            <div className="text-center mt-4 p-3 rounded-xl bg-emerald-900/20 border border-emerald-700/30 anim-rise" style={{ animationDelay: "310ms" }}>
              <p className="text-xs text-emerald-500/70"><strong>First time?</strong> Default admin:</p>
              <p className="text-xs text-emerald-400 mt-1 font-mono">admin@agristore.local / admin123</p>
            </div>
          )}
        </div>
      </div>
    </FarmScene>
  );
}
