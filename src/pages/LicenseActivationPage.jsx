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
import { version as APP_VERSION } from '../../package.json';

// Field styling, shared by the two inputs. Theme tokens throughout: the raw
// `bg-slate-900/50 border-slate-600 text-emerald-100` these carried rendered as
// a near-black box with near-white text on the light themes.
const FIELD =
  'w-full px-4 py-3 rounded-xl border t-border t-input-bg t-primary ' +
  'focus:outline-none transition-all duration-200';

export default function LicenseActivationPage({ onActivated }) {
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
      <FarmScene density={3}>
        <div className="text-center anim-pop">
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

  return (
    <FarmScene density={3} className="p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-7">
          <div className="w-24 h-24 mx-auto mb-4 rounded-2xl p-3 shadow-lg flex items-center justify-center
                          border t-border t-card-bg anim-pop">
            <img src={riceIcon} alt="AgriStore" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-3xl font-bold page-title anim-rise" style={{ animationDelay: '60ms' }}>AgriStore</h1>
          <p className="t-secondary mt-2 anim-rise" style={{ animationDelay: '110ms' }}>Agricultural Store Management</p>
        </div>

        {/* Activation Card */}
        <div className="card p-6 shadow-2xl anim-rise" style={{ animationDelay: '160ms' }}>
          <h2 className="text-xl font-bold t-primary mb-1 flex items-center gap-2">
            <Icon name="settings" size={18} className="t-secondary" />
            License Activation
          </h2>
          <p className="text-sm t-muted mb-6">Enter your license key to activate AgriStore</p>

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
          <div className="mt-6 pt-4 border-t t-border">
            <p className="text-xs t-muted text-center">
              Don't have a license key? Contact support with your Machine ID above.
            </p>
          </div>
        </div>

        {/* Footer */}
        <p className="text-center text-xs t-muted mt-6 anim-fade" style={{ animationDelay: '320ms' }}>
          AgriStore v{APP_VERSION} • Licensed Software
        </p>
      </div>
    </FarmScene>
  );
}
