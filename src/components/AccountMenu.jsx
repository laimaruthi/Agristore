// ── Account Menu ──────────────────────────────────────────────────────────────
// The single home for identity and administration. Before this, the header
// showed a non-interactive avatar while the sidebar footer repeated the same
// avatar, name, role and Logout — two identity displays, the prominent one
// inert. Store Settings and Staff & Roles live here too: both are rare,
// manager-only tasks, so they belong with the account rather than alongside
// the day-to-day pages.

import { useState, useRef, useEffect, useCallback } from "react";
import { Badge } from "./UIComponents";
import { Icon } from "./Icon";
import { can } from "../utils/permissions";

export default function AccountMenu({ user, page, setPage, onLogout }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const name = user?.name || user?.email || "User";
  const initial = (user?.name?.[0] || user?.email?.[0] || "U").toUpperCase();
  const manager = can(user, "settings");

  // Administration entries. A staff user gets none of these and sees a menu
  // with just their details and Logout — still useful, never empty.
  const adminItems = [
    { id: "settings", label: "Store Settings", icon: "settings", perm: "settings" },
    { id: "users", label: "Staff & Roles", icon: "user", perm: "users" },
  ].filter((it) => can(user, it.perm));

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  }, []);

  // Dismiss on outside click and on Escape. Pointerdown rather than click so
  // the menu closes before whatever was clicked underneath reacts.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); close(); }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  // Opening with the keyboard should land focus inside the menu, or it is
  // unreachable for anyone not using a mouse.
  useEffect(() => {
    if (open) menuRef.current?.querySelector('[role="menuitem"]')?.focus();
  }, [open]);

  // Up/Down cycle the items the way a native menu does.
  const onMenuKeyDown = (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...menuRef.current.querySelectorAll('[role="menuitem"]')];
    const i = items.indexOf(document.activeElement);
    const next = e.key === "ArrowDown"
      ? items[(i + 1) % items.length]
      : items[(i - 1 + items.length) % items.length];
    next?.focus();
  };

  const go = (id) => { setPage(id); close(false); };

  const itemClass =
    "w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg " +
    "text-left transition-all focus:outline-none";

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl border t-border hover:opacity-80 transition-all"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${name}`}
      >
        <span
          className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold t-btn-grad flex-shrink-0"
          aria-hidden="true"
        >
          {initial}
        </span>
        {/* The name is the first thing to go when the header gets tight. */}
        <span className="text-sm font-semibold t-primary hidden sm:block max-w-[9rem] truncate">{name}</span>
        <span className={`text-[10px] t-muted transition-all ${open ? "rotate-180" : ""}`} aria-hidden="true">▼</span>
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Account"
          onKeyDown={onMenuKeyDown}
          className="absolute right-0 mt-2 w-60 rounded-xl border t-border modal-bg shadow-xl z-50 p-1.5"
        >
          {/* Who you are signed in as — the detail the old sidebar footer carried. */}
          <div className="px-3 py-2.5">
            <div className="text-sm font-semibold t-primary truncate">{name}</div>
            {user?.email && user.email !== name && (
              <div className="text-xs t-muted truncate">{user.email}</div>
            )}
            <div className="mt-1.5">
              <Badge color={manager ? "purple" : "green"}>{manager ? "Manager" : "Staff"}</Badge>
            </div>
          </div>

          {adminItems.length > 0 && (
            <>
              <div className="h-px my-1 t-border border-t" role="separator" />
              {adminItems.map((it) => (
                <button
                  key={it.id}
                  role="menuitem"
                  type="button"
                  onClick={() => go(it.id)}
                  className={`${itemClass} ${page === it.id ? "nav-active" : "t-secondary hover:opacity-80"}`}
                >
                  <Icon name={it.icon} size={16} />
                  <span>{it.label}</span>
                </button>
              ))}
            </>
          )}

          <div className="h-px my-1 t-border border-t" role="separator" />
          <button
            role="menuitem"
            type="button"
            onClick={() => { close(false); onLogout(); }}
            className={`${itemClass} t-secondary hover:text-red-500`}
          >
            <Icon name="logout" size={16} />
            <span>Logout</span>
          </button>
        </div>
      )}
    </div>
  );
}
