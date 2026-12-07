/**
 * License Activation Page
 * Shows when app is not activated with a valid license key.
 *
 * This is the first screen a new install ever shows, and for a while it was the
 * only one that ignored the theme: it painted its own fixed slate/emerald
 * gradient and its own flat panels, so the app you activated looked nothing
 * like the app you then used. It now renders on the theme tokens like every
 * other page, and it moves — the panel rises in, the fields follow, the button
 * spins while the key is checked, and a successful activation draws its tick
 * rather than cutting to a static one.
 */
import { useState, useEffect } from 'react';
import Alert from '../components/Alert';
import { Icon } from '../components/Icon';
import riceIcon from '../assets/sheaf-of-rice.png';
import FarmScene from '../components/FarmScene';
import { fmtDate } from '../utils/helpers';
import { version as APP_VERSION } from '../../package.json';

// Field styling, shared by the two inputs. Theme tokens throughout: the raw
// `bg-slate-900/50 border-slate-600 text-emerald-100` these carried rendered as
// a near-black box with near-white text on the light themes.
const FIELD =
  'w-full px-4 py-3 rounded-xl border t-border t-input-bg t-primary ' +
  'focus:outline-none transition-all duration-200';

export default function LicenseActivationPage({ onActivated, status}) {
  const [licenseKey, setLicenseKey] = useState('');
  const [storeName, setStoreName] = useState('');
  const [machineId, setMachineId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    // Get machine ID on mount
    if (window.electronAPI?.license?.getMachineId) {
      window.electronAPI.license.getMachineId().then(id => {
        setMachineId(id);
      });
    }
  }, []);

  // Clear the "Copied" confirmation on its own rather than leaving it stuck on
  // the button for the rest of the session.
  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const handleActivate = async () => {
    if (!licenseKey.trim()) {
      setError('Please paste your license key');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await window.electronAPI.license.activate(licenseKey.trim(), storeName.trim());

      if (result.success) {
        setSuccess(true);
        setTimeout(() => {
          onActivated && onActivated(result.licenseInfo);
        }, 1500);
      } else {
        setError(result.error || 'Activation failed');
      }
    } catch (err) {
      setError('Activation failed: ' + err.message);
    }

    setLoading(false);
  };

  const handleKeyChange = (e) => {
    // License keys are signed tokens (AGRI2.<payload>.<signature>) — a single
    // long line. Store the raw value verbatim; do not reformat or truncate it.
    setLicenseKey(e.target.value);
  };

  const copyMachineId = () => {
    // Was a blocking window.alert(), which on Windows steals focus and has to
    // be dismissed before you can paste anything. The button says so itself.
    navigator.clipboard.writeText(machineId).then(
      () => setCopied(true),
      () => setError('Could not copy — select the ID above and copy it by hand.')
    );
  };

  if (success) {
    return (
      <FarmScene>
        <div className="card w-full max-w-md p-10 text-center anim-pop">
          {/* The tick is DRAWN (stroke-dashoffset animating to 0) inside a ring
              that scales up behind it, so the moment reads as the app
              confirming something rather than as a new screen appearing. */}
          <svg viewBox="0 0 52 52" className="w-24 h-24 mx-auto mb-5" aria-hidden="true">
            <circle className="tick-ring" cx="26" cy="26" r="24" fill="none"
              stroke="var(--t-accent-from)" strokeWidth="2" />
            <path className="tick-mark" d="M14 27l8 8 16-16" fill="none"
              stroke="var(--t-accent-from)" strokeWidth="3.5"
              strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h1 className="text-2xl font-bold t-primary">License Activated</h1>
          <p className="t-secondary mt-2">
            <span className="spinner-ring mr-2" aria-hidden="true" />
            Loading AgriStore…
          </p>
        </div>
      </FarmScene>
    );
  }

  const expired = status?.status === 'expired';
  const expiredOn = (() => {
    if (!status?.expiryDate) return null;
    // fmtDate formats the stored "YYYY-MM-DD" string directly; the Date is
    // only built to decide whether there is a real date to show at all.
    if (Number.isNaN(new Date(status.expiryDate).getTime())) return null;
    return fmtDate(status.expiryDate);
  })();

  return (
    <FarmScene className="p-4">
      <div className="w-full max-w-md">
        {/* One card, the way the sign-in screen is built. The mark and the
            title used to float above it, straight on the scene — and the
            scene is a sunset, so a muted subtitle and a gradient-filled
            heading had nothing opaque behind them and washed out against the
            bright sky. Everything that is text now sits on the card surface,
            which is opaque over the scene (see .farm-tilt .card). */}
        <div className="card p-8 shadow-2xl anim-rise">
          <div className="text-center mb-8">
            <div className="w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg bg-emerald-500/10 ring-1 ring-emerald-400/20 p-2.5 anim-pop">
              <img src={riceIcon} alt="AgriStore" className="w-full h-full object-contain" />
            </div>
            <h1 className="text-3xl font-bold page-title anim-rise" style={{ animationDelay: '60ms' }}>AgriStore</h1>
            <p className="t-secondary mt-1.5 anim-rise" style={{ animationDelay: '110ms' }}>Agricultural Store Management</p>
          </div>

          <h2 className="text-xl font-bold t-primary mb-1 flex items-center gap-2">
            <Icon name="settings" size={18} className="t-secondary" />
            License Activation
          </h2>
          {/* A licence that RAN OUT and a machine that was never activated
              used to land on exactly the same screen, worded for a first
              install. Somebody whose ten-day key lapsed overnight was told to
              "activate AgriStore", with no indication that anything expired,
              no date, and — the part that actually frightens people — no word
              about whether the shop's records were still there. They are:
              expiry is a check against license.json and never touches the
              database. */}
          {expired ? (
            <div className="mb-6 rounded-xl border t-border t-input-bg p-3">
              <p className="text-sm font-semibold t-primary">
                Your {status?.plan ? `${status.plan} license` : "license"} expired{expiredOn ? ` on ${expiredOn}` : ""}.
              </p>
              <p className="text-sm t-secondary mt-1">
                Enter a renewal key below to carry on. <strong className="t-primary">Your data is safe</strong> — every
                invoice, customer and item is still on this computer, exactly as you left it.
              </p>
            </div>
          ) : (
            <p className="text-sm t-muted mb-6">Enter your license key to activate AgriStore</p>
          )}

          {/* Machine ID */}
          <div className="mb-4 p-3 rounded-xl border t-border t-input-bg">
            <label className="block text-xs font-medium t-muted mb-1">
              Your Machine ID (send this to get your license key)
            </label>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-sm font-mono t-primary select-all break-all">
                {machineId || 'Loading…'}
              </code>
              <button
                onClick={copyMachineId}
                disabled={!machineId}
                className="px-3 py-1.5 text-xs font-semibold text-white t-btn-grad rounded-lg
                           transition-all duration-200 hover:opacity-90 active:scale-95
                           disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
              >
                {/* Width is held by the longer of the two labels so the button
                    doesn't jump when it changes. */}
                <span className="inline-block min-w-[3.5rem]">{copied ? '✓ Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Store Name Input (optional — the verified name comes from the key) */}
          <div className="mb-4">
            <label className="block text-sm font-medium t-secondary mb-2">
              Store Name <span className="t-muted font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="Enter your store name"
              className={FIELD}
            />
          </div>

          {/* License Key Input */}
          <div className="mb-6">
            <label className="block text-sm font-medium t-secondary mb-2">
              License Key
            </label>
            <textarea
              value={licenseKey}
              onChange={handleKeyChange}
              rows={4}
              spellCheck={false}
              placeholder="Paste your license key here (starts with AGRI2.)"
              className={`${FIELD} font-mono text-xs break-all resize-y`}
            />
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-4 anim-rise">
              <Alert variant="error">{error}</Alert>
            </div>
          )}

          {/* Activate Button */}
          <button
            onClick={handleActivate}
            disabled={loading}
            className="w-full py-3 px-6 rounded-xl t-btn-grad text-white font-semibold
                       transition-all duration-200 hover:opacity-90 active:scale-[.98]
                       disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="spinner-ring" aria-hidden="true" /> Activating…
              </span>
            ) : 'Activate License'}
          </button>

          {/* Help Text */}
          <div className="mt-6 pt-4 border-t t-border space-y-2">
            <p className="text-xs t-muted text-center">
              Don't have a license key? Contact support with your Machine ID above.
            </p>
            <p className="text-center text-xs t-muted anim-fade" style={{ animationDelay: '320ms' }}>
              AgriStore v{APP_VERSION} • Licensed Software
            </p>
          </div>
        </div>
      </div>
    </FarmScene>
  );
}
