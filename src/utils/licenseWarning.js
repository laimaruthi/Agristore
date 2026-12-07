// ── Telling someone their licence is about to run out ─────────────────────────
// Until now the first sign a key had expired was the app refusing to open. For
// a shop that is the worst possible moment to find out: the till is the thing
// that stopped, usually with customers at the counter, and getting a renewal
// key means contacting the vendor and quoting a machine ID that is now behind
// a screen you cannot get past.
//
// So the warning has to arrive while the app still WORKS, and it has to carry
// the machine ID, because that is what a renewal request needs.

const DAY = 86400000;

// How much notice is useful depends on the plan. Seven days of warning on a
// ten-day trial means nagging from day three — the warning becomes the
// screen. A week on an annual licence, on the other hand, is not long to get
// hold of a supplier. So it scales with the term, with a floor of three days
// (roughly what it takes to ask for a key and receive one) and a ceiling of
// a fortnight (past that it is not news, it is wallpaper).
export const WARN_FLOOR_DAYS = 3;
export const WARN_CEILING_DAYS = 14;
export const WARN_FALLBACK_DAYS = 7;

/**
 * @param {number|null} termDays  the licence's full span, if it can be worked out
 */
export function warnWithinDays(termDays) {
  if (!Number.isFinite(termDays) || termDays <= 0) return WARN_FALLBACK_DAYS;
  return Math.min(WARN_CEILING_DAYS, Math.max(WARN_FLOOR_DAYS, Math.round(termDays * 0.2)));
}

/**
 * Whether to warn, and what about.
 *
 * @param {object|null} status  what checkLicense() returned
 * @param {Date} now
 * @returns {null | {daysLeft:number, expiresOn:string, termDays:number|null,
 *                   withinDays:number, urgent:boolean, plan:string|null,
 *                   machineId:string|null}}
 */
export function expiryWarning(status, now = new Date()) {
  // An invalid licence is not warned about — it is already being handled by
  // the activation screen, and a banner there would be telling somebody their
  // licence is "about to" expire on the screen explaining that it has.
  if (!status || !status.valid || !status.expiryDate) return null;

  const expiry = new Date(status.expiryDate);
  if (Number.isNaN(expiry.getTime())) return null;

  const issued = status.issuedAt ? new Date(status.issuedAt) : null;
  const termDays = issued && !Number.isNaN(issued.getTime())
    ? Math.round((expiry - issued) / DAY)
    : null;

  const withinDays = warnWithinDays(termDays);
  const daysLeft = Math.ceil((expiry - now) / DAY);

  // Already gone: not this component's job.
  if (daysLeft < 0) return null;
  if (daysLeft > withinDays) return null;

  return {
    daysLeft,
    expiresOn: String(status.expiryDate).split(/[T ]/)[0],
    termDays,
    withinDays,
    // The last day, and the day itself. At this point the warning stops being
    // dismissable — there is no "remind me tomorrow" left.
    urgent: daysLeft <= 1,
    plan: status.plan || null,
    machineId: status.machineId || null,
  };
}

const DISMISS_KEY = "agristore_license_warn_dismissed";
const today = (now) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * Dismissal lasts for the DAY, not forever. A banner that can be silenced
 * permanently is one that will be silenced on the day it first appears and
 * never seen again; one that cannot be dismissed at all is noise somebody
 * learns to look past. Coming back each morning is the version that is still
 * being read on the last day.
 */
export function isDismissed(warning, now = new Date()) {
  if (!warning || warning.urgent) return false;
  try {
    return localStorage.getItem(DISMISS_KEY) === today(now);
  } catch {
    return false;
  }
}

export function dismissForToday(now = new Date()) {
  try {
    localStorage.setItem(DISMISS_KEY, today(now));
  } catch {
    /* a locked-down profile just means the banner comes back; nothing breaks */
  }
}
