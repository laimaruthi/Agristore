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
  const [email, setEmail] = useState("");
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
          {typeof localStorage !== 'undefined' && !localStorage.getItem('agristore_has_logged_in') && (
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
