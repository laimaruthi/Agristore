/**
 * Sidebar - Navigation component with role-based access
 * Manager: Full access to all features
 * Staff: Limited access (Dashboard, Customers, Items, Invoices)
 */
import { Icon } from "../components/Icon";
import { can, PAGE_PERMISSION } from "../utils/permissions";


export default function Sidebar({ page, setPage, user, storeInfo, mobileOpen, setMobileOpen }) {
  const features = storeInfo?.features || {};
  const allLinks = [
    { id: "dashboard", label: "Dashboard", icon: "dashboard" },
    { id: "customers", label: "Customers", icon: "users" },
    { id: "items", label: "Items", icon: "package" },
    { id: "invoices", label: "Invoices", icon: "invoice" },
    { id: "purchases", label: "Purchase History", icon: "cart" },
    { id: "otherExpenses", label: "Other Expenses", icon: "wallet" },
    { id: "reports", label: "Reports", icon: "reports", flag: "reports_advanced" },
    // Users ("Staff & Roles") and Store Settings now live in the header
    // account menu — see components/AccountMenu.jsx. The sidebar is for the
    // day-to-day pages; those two are rare, manager-only administration.
  ].filter((l) => l.flag ? features[l.flag] !== false : true);

  // Filtered by the same permission table renderPage() enforces, so the nav
  // can't drift out of step with what is actually reachable.
  const links = allLinks.filter((l) => can(user, PAGE_PERMISSION[l.id]));

  const navClick = (id) => { setPage(id); if (setMobileOpen) setMobileOpen(false); };

  return (
    <>
    {mobileOpen && <div className="mobile-sidebar-overlay fixed inset-0 bg-black/60 z-20" onClick={() => setMobileOpen(false)} aria-hidden="true"></div>}
    <aside
      className={`w-56 sidebar-bg flex flex-col h-screen fixed left-0 top-0 shadow-lg z-30 sidebar-desktop ${mobileOpen ? "mobile-open" : ""}`}
      aria-label="Main navigation"
    >
      <nav className="flex-1 p-3 pt-5 space-y-0.5" aria-label="Pages">
        {links.map((l) => {
          const active = page === l.id;
          return (
            <button
              key={l.id}
              onClick={() => navClick(l.id)}
              aria-current={active ? "page" : undefined}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm flex items-center gap-3 transition-all ${active ? "nav-active" : "nav-inactive"}`}
            >
              <Icon name={l.icon} size={18} />
              <span>{l.label}</span>
              {active && <span className="ml-auto w-1.5 h-4 rounded-full" style={{ background: "linear-gradient(180deg,#34d399,#059669)" }}></span>}
            </button>
          );
        })}
      </nav>
      {/* The identity block that used to live here (avatar, name, role badge,
          Logout) moved to the header account menu, so it isn't rendered in two
          places. This frees the sidebar to be navigation only. */}
    </aside>
    </>
  );
}
