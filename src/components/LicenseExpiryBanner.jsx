// ── Licence expiry warning ────────────────────────────────────────────────────
// Shown while the app still works, which is the whole point: once the licence
// lapses the activation screen takes over and the machine ID the customer
// needs in order to ASK for a renewal is behind it.
//
// It carries the machine ID for that reason. "Your licence expires on Friday"
// is only half a message if acting on it means hunting for a number.

import { useState } from "react";
import { Icon } from "./Icon";
import { fmtDate } from "../utils/helpers";
import { isDismissed, dismissForToday } from "../utils/licenseWarning";

const dayText = (n) => (n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/**
 * @param {object} warning  from expiryWarning(); the caller renders nothing if null
 */
export default function LicenseExpiryBanner({ warning }) {
  const [hidden, setHidden] = useState(() => isDismissed(warning));
  const [copied, setCopied] = useState(false);

  if (!warning || hidden) return null;
  const { daysLeft, expiresOn, urgent, plan, machineId } = warning;

  const copy = () => {
    if (!machineId) return;
    try {
      navigator.clipboard.writeText(machineId).then(
        () => { setCopied(true); setTimeout(() => setCopied(false), 1600); },
        () => {}
      );
    } catch { /* clipboard refused; the ID is selectable on screen either way */ }
  };

  return (
    <div
      role="status"
      aria-label="Licence expiry warning"
      className="no-print flex flex-wrap items-center gap-x-3 gap-y-2 px-3 md:px-6 py-2.5
                 border-b t-border t-card-bg"
    >
      {/* The pill is the only filled colour here. Both fills carry a white
          label and are contrast-checked (see button-label-contrast.test.js);
          the surrounding strip stays on theme surfaces so it reads the same
          on all fifteen themes. */}
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold text-white
                    ${urgent ? "bg-red-600" : "bg-amber-600"}`}
      >
        <Icon name="warning" size={13} />
        {urgent ? "Licence expires" : "Licence expiring"} {dayText(daysLeft)}
      </span>

      <span className="text-sm t-secondary">
        {plan ? <strong className="t-primary">{plan}</strong> : "Your licence"}
        {plan ? " ends " : " ends "}
        <strong className="t-primary">{fmtDate(expiresOn)}</strong>. Contact support for a renewal key.
      </span>

      {machineId && (
        <span className="inline-flex items-center gap-1.5 text-xs t-muted">
          <span>Machine ID</span>
          <code className="font-mono t-secondary select-all">{machineId.slice(0, 16)}{machineId.length > 16 ? "…" : ""}</code>
          <button
            type="button"
            onClick={copy}
            className="px-2 py-0.5 rounded-md border t-border t-secondary hover:opacity-80 active:scale-95 transition-all"
          >
            <span className="inline-block min-w-[3.1rem] text-center">{copied ? "✓ Copied" : "Copy"}</span>
          </button>
        </span>
      )}

      {/* On the last day there is no "remind me tomorrow" left to offer. */}
      {!urgent && (
        <button
          type="button"
          onClick={() => { dismissForToday(); setHidden(true); }}
          aria-label="Hide until tomorrow"
          className="ml-auto px-2 py-1 rounded-md text-xs font-semibold t-muted hover:opacity-80 active:scale-95 transition-all"
        >
          Hide for today
        </button>
      )}
    </div>
  );
}
