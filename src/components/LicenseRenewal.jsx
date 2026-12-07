// ── Renew licence, from inside the working app ───────────────────────────────
// This existed nowhere before. The activation screen only renders when the
// licence is INVALID, so the one moment a renewal key could be entered was
// after the app had already locked the shop out — which is precisely the
// moment the expiry warning exists to avoid. A shopkeeper who saw the warning,
// rang for a key and received it had nowhere to put it.
//
// The backend always supported this: activateLicense() verifies the signature
// and the machine, then overwrites the stored licence whether or not the old
// one had run out. Only the way in was missing.

import { useState } from "react";
import Alert from "./Alert";
import { Icon } from "./Icon";
import { fmtDate } from "../utils/helpers";

const DAY = 86400000;

/** Remaining days, or null for a licence with no expiry. */
const daysLeftOf = (expiryDate) => {
  if (!expiryDate) return null;
  const d = new Date(expiryDate);
  return Number.isNaN(d.getTime()) ? null : Math.ceil((d - Date.now()) / DAY);
};

/**
 * @param {object|null} status      what license.check() last returned
 * @param {() => void} onRenewed    re-check, so the banner and the header clear
 * @param {string} [storeName]
 */
export default function LicenseRenewal({ status, onRenewed, storeName = "" }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [copied, setCopied] = useState(false);

  // Browser mode and check failures have no licence to speak of; showing an
  // activation box there would invite pasting a key into nothing.
  const available = !!window.electronAPI?.license?.activate;
  if (!available || !status || status.status === "browser_mode") return null;

  const machineId = status.machineId || "";
  const daysLeft = daysLeftOf(status.expiryDate);
  const lifetime = !status.expiryDate;

  const tone = lifetime ? "lifetime"
    : daysLeft < 0 ? "expired"
    : daysLeft <= 7 ? "soon"
    : "ok";

  const copyId = () => {
    if (!machineId) return;
    navigator.clipboard?.writeText(machineId).then(
      () => { setCopied(true); setTimeout(() => setCopied(false), 1600); },
      () => {}
    );
  };

  const renew = async () => {
    const trimmed = key.trim();
    if (!trimmed) { setError("Paste the renewal key you were sent."); return; }
    setBusy(true); setError(""); setDone("");
    try {
      const result = await window.electronAPI.license.activate(trimmed, (storeName || "").trim());
      if (result?.success) {
        setKey("");
        setDone("Licence updated.");
        // The caller re-reads the licence; until it does, the figures above
        // would still show the OLD expiry, which reads as the key not working.
        if (onRenewed) await onRenewed();
      } else {
        // The backend's message is the useful one — it names the machine when
        // a key was issued for a different computer.
        setError(result?.error || "That key could not be applied.");
      }
    } catch (e) {
      setError("Could not reach the licence service: " + (e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card p-5" aria-label="Licence">
      <h3 className="text-lg font-bold t-primary mb-1 flex items-center gap-2">
        <Icon name="settings" size={17} className="t-secondary" />
        Licence
      </h3>
      <p className="text-sm t-muted mb-4">
        Renew without waiting for the app to lock. Send your Machine ID to support, then paste the key they send back.
      </p>

      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
        <div>
          <dt className="text-[11px] uppercase tracking-wide t-muted">Plan</dt>
          <dd className="text-sm font-semibold t-primary">{status.plan || "—"}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide t-muted">Expires</dt>
          <dd className="text-sm font-semibold t-primary">
            {lifetime ? "Never" : fmtDate(String(status.expiryDate).split(/[T ]/)[0])}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide t-muted">Status</dt>
          <dd className="text-sm font-semibold">
            <span
              data-tone={tone}
              className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold text-white ${
                tone === "expired" ? "bg-red-600" : tone === "soon" ? "bg-amber-600" : "bg-emerald-600"
              }`}
            >
              {lifetime ? "Lifetime"
                : daysLeft < 0 ? "Expired"
                : daysLeft === 0 ? "Expires today"
                : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
            </span>
          </dd>
        </div>
      </dl>

      {machineId && (
        <div className="mb-4 p-3 rounded-xl border t-border t-input-bg">
          <label className="block text-xs font-medium t-muted mb-1">
            Your Machine ID — send this to support to get a renewal key
          </label>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-sm font-mono t-primary select-all break-all">{machineId}</code>
            <button
              type="button"
              onClick={copyId}
              className="px-3 py-1.5 text-xs font-semibold text-white t-btn-grad rounded-lg
                         transition-all hover:opacity-90 active:scale-95 flex-shrink-0"
            >
              <span className="inline-block min-w-[3.5rem]">{copied ? "✓ Copied" : "Copy"}</span>
            </button>
          </div>
        </div>
      )}

      <label className="block text-sm font-medium t-secondary mb-2" htmlFor="renewal-key">
        Renewal key
      </label>
      <textarea
        id="renewal-key"
        value={key}
        onChange={(e) => { setKey(e.target.value); setError(""); setDone(""); }}
        rows={3}
        spellCheck={false}
        placeholder="Paste the key you were sent (starts with AGRI2.)"
        className="w-full px-3 py-2 rounded-xl border t-border t-input-bg t-primary
                   font-mono text-xs break-all resize-y mb-3"
      />

      {error && <div className="mb-3"><Alert variant="error">{error}</Alert></div>}
      {done && <div className="mb-3"><Alert variant="success">{done}</Alert></div>}

      <button
        type="button"
        onClick={renew}
        disabled={busy || !key.trim()}
        className="px-5 py-2.5 rounded-xl t-btn-grad text-white font-semibold
                   transition-all hover:opacity-90 active:scale-[.98]
                   disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {busy ? (
          <span className="flex items-center justify-center gap-2">
            <span className="spinner-ring" aria-hidden="true" /> Applying…
          </span>
        ) : "Apply renewal key"}
      </button>
    </section>
  );
}
