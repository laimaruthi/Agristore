/**
 * Store Settings Page - Store info, themes, backups, Google Drive sync
 */
import { useState, useRef, useEffect, useMemo } from "react";
import LicenseRenewal from '../components/LicenseRenewal';
import DisplayControls from '../components/DisplayControls';
import { beginBulkWrite, endBulkWrite } from "../services/dataHooks";
import { Modal, Btn, Input, useToast } from "../components/UIComponents";
import { today, exportCSV } from "../utils/helpers";
import { FirebaseSyncSettings } from "../components/FirebaseSyncComponents";
import UpdateSettings from "../components/UpdateSettings";

function StoreSettingsPage({ 
  storeInfo, setStoreInfo, 
  user, setBgImageLocal, 
  customers, setCustomers,
  items, setItems,
  invoices, setInvoices,
  users, setUsers,
  activity, setActivity,
  categories, setCategories,
  companies, setCompanies,
  purchases, setPurchases,
  purchaseItems, setPurchaseItems,
  purchaseCategories, setPurchaseCategories,
  globalGdriveConnected, setGlobalGdriveConnected,
  // Google Drive utilities (passed from App)
  loadGoogleScripts,
  getGoogleDriveToken,
  restoreGDriveConnection,
  clearGDriveConnection,
  uploadToGoogleDriveWithHistory,
  canPerformGDriveBackup,
  isBackupDataValid,
  recordGDriveBackup,
  recordGDriveError,
  getGDriveBackupStats,
  GDRIVE_RATE_LIMIT,
  LocalBackupSection,
  licenseStatus,
  onLicenseRenewed,
  displayProps
}) {
  // ── Sections ────────────────────────────────────────────────────────────
  // Twelve cards in one flat list ran to nearly three screens, and because
  // every card was equally prominent the shop's own name sat beside SQLite
  // maintenance. Worse, half the cards are short — "Theme & Text Size" is a
  // hundred pixels tall in a seven-hundred-pixel column — so most of the page
  // was air.
  //
  // Grouping them cuts the page to about a screen and lets the short cards
  // pack side by side instead of each claiming a full-width row. The Save
  // button stays in the sticky header above the tabs, and the form state lives
  // in this component, so moving between sections never loses an edit.
  const SETTINGS_TABS = [
    { key: "shop", label: "Shop", hint: "Name, GST, reports" },
    { key: "look", label: "Appearance", hint: "Theme, layout, background" },
    { key: "data", label: "Backup & Data", hint: "Backups, restore, storage" },
    { key: "system", label: "System", hint: "Updates, licence, database" },
  ];
  const [tab, setTab] = useState(() => {
    try { return localStorage.getItem("agristore_settings_tab") || "shop"; } catch { return "shop"; }
  });
  const pickTab = (key) => {
    setTab(key);
    try { localStorage.setItem("agristore_settings_tab", key); } catch { /* nothing breaks */ }
  };
  // Appended to a card's own class list, so nothing has to be wrapped or
  // moved; `hidden` takes it out of the grid entirely rather than leaving a
  // gap where it was.
  const onTab = (key) => (tab === key ? "" : "hidden");
  // For cards that are components and have no class of their own to extend.
  const wrapTab = (key) => (tab === key ? "contents" : "hidden");

  const [form, setForm] = useState(() => {
    const bgFromStorage = localStorage.getItem("bgImage_store") || "";
    return { ...storeInfo, bgImage: bgFromStorage || storeInfo.bgImage };
  });

  // `form` is seeded ONCE, from whatever storeInfo held at mount. storeInfo is
  // read asynchronously from the database, so opening this page before that
  // read lands seeded the form from an empty object — every field rendered
  // blank, as though the store had no details saved.
  //
  // This fills them in when the real data arrives, and runs at most once:
  //  • guarded by hydratedRef, so later storeInfo updates (the layout toggle
  //    below writes one) cannot re-stomp the form mid-edit;
  //  • merged as { ...storeInfo, ...prev } so anything already typed WINS.
  //    Spreading the other way round would discard edits made while the read
  //    was still in flight.
  const hydratedRef = useRef(Object.keys(storeInfo || {}).length > 0);
  useEffect(() => {
    if (hydratedRef.current) return;
    if (!storeInfo || Object.keys(storeInfo).length === 0) return;
    hydratedRef.current = true;
    setForm((prev) => ({ ...storeInfo, ...prev }));
  }, [storeInfo]);
  const [saved, setSaved] = useState(false);
  const bgRef = useRef(null);
  const [bgError, setBgError] = useState("");
  const [bgUploading, setBgUploading] = useState(false);
  const showToast = useToast();

  // Database Health State
  const [dbHealth, setDbHealth] = useState(null);
  const [checkpoints, setCheckpoints] = useState([]);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [dbType, setDbType] = useState('indexeddb'); // 'sqlite' or 'indexeddb'
  const [isVacuuming, setIsVacuuming] = useState(false);
  
  // Firebase Sync State
  const [showFirebaseSetup, setShowFirebaseSetup] = useState(false);

  // Check database health on mount
  useEffect(() => {
    checkDatabaseHealth();
    // Detect database type
    if (window.electronAPI?.useSQLite) {
      setDbType('sqlite');
    }
  }, []);

  const checkDatabaseHealth = async () => {
    setIsCheckingHealth(true);
    try {
      // SQLite (Electron) path — uses IPC
      if (window.electronAPI?.db?.checkHealth) {
        const health = await Promise.race([
          window.electronAPI.db.checkHealth(),
          new Promise((_, rej) => setTimeout(() => rej(new Error('Health check timed out (8s)')), 8000))
        ]);
        setDbHealth(health);
      } else {
        setDbHealth({ status: 'ok', backend: 'indexeddb' });
      }
    } catch (err) {
      setDbHealth({ status: 'error', error: err.message });
    }
    setIsCheckingHealth(false);
  };

  // SQLite-specific: Vacuum/Optimize database
  const vacuumDatabase = async () => {
    if (!window.electronAPI?.db?.vacuum) {
      showToast("Vacuum only available for SQLite database", "warning");
      return;
    }
    setIsVacuuming(true);
    try {
      const result = await window.electronAPI.db.vacuum();
      if (result.success) {
        showToast("Database optimized successfully!", "success");
        checkDatabaseHealth();
      } else {
        showToast("Vacuum failed: " + result.error, "error");
      }
    } catch (err) {
      showToast("Vacuum failed: " + err.message, "error");
    }
    setIsVacuuming(false);
  };

  // SQLite-specific: Create file backup
  const createSQLiteBackup = async () => {
    if (!window.electronAPI?.saveBackupDialog) {
      showToast("SQLite backup only available in desktop app", "warning");
      return;
    }
    try {
      const filePath = await window.electronAPI.saveBackupDialog();
      if (!filePath) return;

      const result = await window.electronAPI.db.createBackup(filePath);
      if (result.success) {
        showToast(`Backup created: ${result.path}`, "success");
      } else {
        showToast("Backup failed: " + result.error, "error");
      }
    } catch (err) {
      showToast("Backup failed: " + err.message, "error");
    }
  };

  // SQLite-specific: Restore from file backup
  const restoreSQLiteBackup = async () => {
    if (!window.electronAPI?.selectBackupFile) {
      showToast("SQLite restore only available in desktop app", "warning");
      return;
    }
    if (!confirm("⚠️ This will replace ALL current data with the backup. Are you sure?")) {
      return;
    }
    try {
      const filePath = await window.electronAPI.selectBackupFile();
      if (!filePath) return;
      
      const result = await window.electronAPI.db.restoreBackup(filePath);
      if (result.success) {
        showToast("Database restored! Restarting...", "success");
        setTimeout(() => window.location.reload(), 1500);
      } else {
        showToast("Restore failed: " + result.error, "error");
      }
    } catch (err) {
      showToast("Restore failed: " + err.message, "error");
    }
  };

  const createManualCheckpoint = async () => {
    try {
      const db = await getDatabase();
      await db.createCheckpoint();
      setCheckpoints(db.getCheckpoints());
      showToast("Checkpoint created successfully!", "success");
    } catch (err) {
      showToast("Failed to create checkpoint", "error");
    }
  };

  const restoreFromCheckpoint = async (index) => {
    if (!confirm("This will restore data from checkpoint. Current data will be replaced. Continue?")) {
      return;
    }
    try {
      const db = await getDatabase();
      await db.restoreFromCheckpoint(index);
      showToast("Data restored from checkpoint! Refreshing...", "success");
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      showToast("Failed to restore from checkpoint: " + err.message, "error");
    }
  };

  // Restore from Backup State
  const restoreInputRef = useRef(null);
  const [restorePreview, setRestorePreview] = useState(null);
  const [restoreStatus, setRestoreStatus] = useState("idle");
  const [restoreError, setRestoreError] = useState(null);

  // Restore from Google Drive backup — REMOVED (Google Drive feature was removed)
  // Auto-restore connection / fetch history hooks were removed along with the UI.

  // Handle restore file selection
  const handleRestoreFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        
        // Validate backup structure
        const requiredKeys = ["customers", "items", "invoices"];
        const hasRequired = requiredKeys.every((k) => k in data);
        
        if (!hasRequired) {
          setRestoreError("Invalid backup file. Missing required data (customers, items, or invoices).");
          setRestoreStatus("error");
          return;
        }
        
        // Show preview
        setRestorePreview({
          date: data.date || data._meta?.exportedAt || "Unknown",
          version: data.version || data._meta?.version || "1.0",
          counts: {
            customers: (data.customers || []).length,
            items: (data.items || []).length,
            invoices: (data.invoices || []).length,
            users: (data.users || []).length,
            purchases: (data.purchases || []).length,
            companies: (data.companies || []).length,
            categories: (data.categories || []).length,
            activity: (data.activity || []).length,
          },
          data,
        });
        setRestoreStatus("preview");
        setRestoreError(null);
      } catch (err) {
        setRestoreError("Failed to parse backup file: " + err.message);
        setRestoreStatus("error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // Confirm and execute restore
  const confirmRestore = async () => {
    if (!restorePreview?.data) return;
    
    setRestoreStatus("restoring");
    setRestoreError(null);

    // The operator confirmed this restore against a preview of the file, so
    // the per-collection drop prompts would just be the same question eight
    // more times.
    beginBulkWrite();
    try {
      const d = restorePreview.data;

      // CRITICAL: await every setter. Each one writes asynchronously to SQLite
      // (or IndexedDB fallback). Without await, the user can refresh before
      // writes finish and lose all restored data.
      if (d.customers) await setCustomers(d.customers);
      if (d.items) await setItems(d.items);
      if (d.invoices) await setInvoices(d.invoices);
      if (d.users) await setUsers(d.users);
      if (d.activity) await setActivity(d.activity);
      if (d.storeInfo) await setStoreInfo(d.storeInfo);
      if (d.companies) await setCompanies(d.companies);
      if (d.purchases) await setPurchases(d.purchases);
      if (d.purchaseItems) await setPurchaseItems(d.purchaseItems);

      // Merge categories from backup + extract from items to ensure all are visible in Manage Categories
      const backupCategories = d.categories || [];
      const itemCategories = (d.items || []).map(i => i.category).filter(Boolean);
      const purchaseItemCategories = (d.purchaseItems || []).map(i => i.category).filter(Boolean);
      const allCats = [...new Set([...backupCategories, ...itemCategories, ...purchaseItemCategories])].filter(Boolean);
      await setCategories(allCats);

      // Also merge purchase categories
      const backupPurCats = d.purchaseCategories || [];
      const purItemCats = (d.purchaseItems || []).map(i => i.category).filter(Boolean);
      const allPurCats = [...new Set([...backupPurCats, ...purItemCats])].filter(Boolean);
      await setPurchaseCategories(allPurCats);

      setRestoreStatus("success");
      setRestorePreview(null);

      // Reset after showing success message
      setTimeout(() => setRestoreStatus("idle"), 3000);
    } catch (err) {
      setRestoreError("Restore failed: " + err.message);
      setRestoreStatus("error");
    } finally {
      endBulkWrite();
    }
  };

  // Cancel restore
  const cancelRestore = () => {
    setRestorePreview(null);
    setRestoreStatus("idle");
    setRestoreError(null);
  };

  // Backup data object
  const backupData = useMemo(() => ({
    customers,
    items,
    invoices,
    users,
    activity,
    storeInfo,
    categories,
    companies,
    purchases,
    purchaseItems,
    purchaseCategories,
  }), [customers, items, invoices, users, activity, storeInfo, categories, companies, purchases, purchaseItems, purchaseCategories]);

  // ── Google Drive backup feature was removed ────────────────────────────────
  // (connectGDrive / disconnectGDrive / performBackup / manualBackup /
  //  toggleAutoBackup and the auto-backup-on-change effect are gone.)

  // Download local JSON backup
  const downloadLocalBackup = () => {
    const backup = {
      version: "1.0",
      date: new Date().toISOString(),
      ...backupData,
    };
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `uzhavan_backup_${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBgUpload = (e) => {
    const file = e.target.files[0]; if (!file) return;
    setBgError("");
    const validTypes = ["image/jpeg", "image/png"];
    if (!validTypes.includes(file.type)) { setBgError("Only JPG and PNG images are allowed."); e.target.value = ""; return; }
    if (file.size > 1 * 1024 * 1024) { setBgError(`Image too large (${(file.size / 1024 / 1024).toFixed(1)}MB). Maximum size is 1MB.`); e.target.value = ""; return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      // Store full-quality image in its own localStorage key (not in storeInfo/Firestore)
      try { localStorage.setItem("bgImage_store", dataUrl); } catch { setBgError("Image too large for browser storage."); return; }
      setForm((p) => ({ ...p, bgImage: dataUrl }));
    };
    reader.readAsDataURL(file);
  };
  const ff = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  // Dashboard layout. Written to BOTH places on purpose:
  //  • setStoreInfo applies it immediately, the way the theme does — a display
  //    preference that needs a separate "Save" click feels broken.
  //  • setForm keeps the page's own copy in step. `form` is seeded from
  //    storeInfo once and never resyncs, so leaving it stale would mean the
  //    next Save Settings wrote the OLD layout back over the new one.
  const setDashboardUI = (mode) => {
    setForm((p) => ({ ...p, dashboardUI: mode }));
    setStoreInfo((prev) => ({ ...(prev || {}), dashboardUI: mode }));
  };
  // storeInfo is the value App.jsx actually renders from, so it is the one to
  // reflect here. Anything but "new" is the classic layout.
  const dashboardUI = storeInfo?.dashboardUI === "new" ? "new" : "classic";
  const save = () => {
    // MERGE, never replace. `form` is seeded once from storeInfo and does not
    // resync, so a wholesale replace drops any key the form has never heard of
    // — including settings written from outside this page (the theme, picked in
    // the display dock; the dashboard layout, toggled below) and anything saved
    // after this component mounted. Spreading `prev` first keeps those; `form`
    // still wins for every field this page actually edits.
    setStoreInfo((prev) => ({ ...(prev || {}), ...form, bgImage: "" })); // bgImage never goes to Firestore
    if (setBgImageLocal) setBgImageLocal(form.bgImage || ""); // update parent for live CSS
    setSaved(true); 
    showToast("Store settings saved successfully", "success");
    setTimeout(() => setSaved(false), 2500);
  };

  const roleAccess = form.roleAccess || { salesperson: { dashboard: true, customers: true, items: true, invoices: true, users: false, settings: false } };
  const spAccess = roleAccess.salesperson || {};
  const toggleAccess = (pageId) => {
    const updated = { ...spAccess, [pageId]: !spAccess[pageId] };
    setForm((p) => ({ ...p, roleAccess: { ...roleAccess, salesperson: updated } }));
  };

  const accessPages = [
    { id: "dashboard", label: "Dashboard", icon: "📊" },
    { id: "customers", label: "Customers", icon: "👥" },
    { id: "items", label: "Items", icon: "📦" },
    { id: "invoices", label: "Invoices", icon: "🧾" },
    { id: "users", label: "Users", icon: "👤" },
    { id: "settings", label: "Store Settings", icon: "🏪" },
  ];

  return (
    <div className="space-y-5">
      {/* ✅ Sticky Header with Save Button */}
      {/* A sticky page header is a SURFACE, not a control.
          It used to be `bg-gradient-to-r from-emerald-900/95 to-emerald-800/95`
          — and the theme bridge maps emerald gradients onto the theme's button
          gradient, because that is what an emerald gradient is in every other
          place this app uses one. So this bar rendered as a full-width primary
          button: bright, saturated, with the heading sitting on it at poor
          contrast. It takes the solid theme surface instead, which is what it
          was always trying to be. */}
      <div className="sticky top-0 z-20 -mx-4 px-4 py-3 settings-bar backdrop-blur-sm border-b t-border flex items-center justify-between">
        <h1 className="text-2xl font-bold page-title">Store Settings</h1>
        <div className="flex items-center gap-3">
          {saved && <span className="text-emerald-400 text-sm font-semibold bg-emerald-900/40 px-3 py-1.5 rounded-xl border border-emerald-600/30">✓ Saved!</span>}
          <Btn onClick={save}>💾 Save Settings</Btn>
        </div>
      </div>
      
      {/* Section switcher. It WRAPS rather than scrolling sideways: measured
          at the app's 140% text size the four tabs no longer fit, and a
          horizontal scroller simply hides "System" with no affordance —
          on the setting chosen by the person least able to hunt for it.
          A second row costs about forty pixels, once. */}
      <div className="flex flex-wrap gap-2 no-print pb-1" role="tablist" aria-label="Settings sections">
        {SETTINGS_TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => pickTab(t.key)}
              className={`px-4 py-2 rounded-xl border text-sm font-semibold transition-all
                          active:scale-95 ${active
                            ? "t-btn-grad text-white border-transparent shadow-md"
                            : "t-border t-secondary hover:opacity-80"}`}
            >
              {t.label}
              {/* Solid white on the active tab, not white/70. Every theme's
                  button colour only just clears 4.5:1 with SOLID white — the
                  lightest is 4.59:1 — so dimming the hint to 70% put it at
                  3.05:1, and it failed on twelve of the fifteen themes (85%
                  still failed on ten). The hint stays secondary through size
                  and weight instead, which costs nothing. */}
              <span className={`hidden md:inline ml-2 font-normal text-xs ${active ? "text-white" : "t-muted"}`}>
                {t.hint}
              </span>
            </button>
          );
        })}
      </div>

      {/* One grid, three columns on a wide screen. The column wrappers below
          are `contents`, so every card is a direct grid item and the short
          ones pack together instead of each taking a full-width row in a
          hand-balanced column. items-start stops a tall neighbour stretching
          a short card into empty space. */}
      {/* Multi-column rather than a grid, because the browser balances column
          HEIGHTS: a grid flows row by row, so a short card lands under a tall
          one and leaves the third column half empty.
          break-inside-avoid is aimed at `.card`, NOT at the direct children —
          the two wrappers below are `display: contents`, so the cards are not
          direct children and a first attempt let the backup table split away
          from its own card into the next column, with its buttons clipped. */}
      <div className="columns-1 lg:columns-2 xl:columns-3 gap-5 [&_.card]:break-inside-avoid [&_.card]:mb-5">
        
        {/* Left Column */}
        <div className="contents">
          {/* Store Info */}
          <div className={`card p-5 space-y-4 ${onTab("shop")}`}>
            <h2 className="font-bold t-primary mb-1">🏪 Store Information</h2>
            <Input label="Store Name" value={form.name} onChange={ff("name")} />
            <Input label="Address" value={form.address} onChange={ff("address")} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Phone" value={form.phone} onChange={ff("phone")} />
              <Input label="Email" value={form.email} onChange={ff("email")} />
            </div>
            {/* ✅ GST & License Numbers */}
            <Input label="GST Number" value={form.gstNo || ""} onChange={ff("gstNo")} placeholder="e.g., 33AAAAA0000A1Z5" />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Pesticides License No." value={form.pesticidesLicense || ""} onChange={ff("pesticidesLicense")} placeholder="Pesticides license number" />
              <Input label="Fertilizers License No." value={form.fertilizersLicense || ""} onChange={ff("fertilizersLicense")} placeholder="Fertilizers license number" />
            </div>
          </div>

          {/* Theme and Text Size used to be two cards here. They are display
              preferences that EVERY user wants — most of all the staff member
              on the counter PC, who cannot open this page at all — so they now
              live in the dock pinned to the bottom-left corner of every screen
              (components/DisplayDock.jsx). Keeping a second copy here would
              mean two controls for one setting, which is how they drift. */}
          {/* The controls themselves, not a note saying where they went.
              This card used to read "these moved to the palette button in the
              bottom-left corner" — a whole card spent apologising, on a tab
              that was then mostly empty. The dock still exists and is still
              how a counter user reaches them from any page; this is where a
              manager looks for them. Same component, so they cannot diverge. */}
          {/* Split in two rather than one tall card. All five sections
              together came to 975px beside 210px neighbours — the same dead
              column the tabs were meant to remove, just moved. The dock still
              shows them as one stack, because a 19rem panel has no other
              option; here there is room for two cards that balance. */}
          <div className={`card p-5 ${onTab("look")}`}>
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="font-bold t-primary">🎨 Display</h2>
              <span className="text-[11px] t-muted">also in the palette button</span>
            </div>
            {displayProps
              ? <DisplayControls {...displayProps} sections={["size", "backdrop", "accent", "buttons"]} />
              : <p className="text-xs t-muted">Open the palette button in the bottom-left corner to change these.</p>}
          </div>

          <div className={`card p-5 ${onTab("look")}`}>
            <h2 className="font-bold t-primary mb-3">🌈 Theme</h2>
            {displayProps
              ? <DisplayControls {...displayProps} sections={["theme"]} />
              : <p className="text-xs t-muted">Open the palette button in the bottom-left corner to change the theme.</p>}
          </div>

          <div className={`card p-5 ${onTab("look")}`}>
            <h2 className="font-bold t-primary mb-1">📊 Dashboard Layout</h2>
            <p className="text-xs t-muted mb-4">
              Applies immediately to everyone who signs in on this store.
            </p>

            <div
              className="flex gap-2 p-1 rounded-xl border t-border"
              style={{ background: "var(--t-input-bg)" }}
              role="group"
              aria-label="Dashboard layout"
            >
              {[
                { id: "classic", label: "Classic", hint: "Count tiles first" },
                { id: "new", label: "Counter View", hint: "What needs doing first" },
              ].map((opt) => {
                const active = dashboardUI === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDashboardUI(opt.id)}
                    aria-pressed={active}
                    className={`flex-1 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                      active ? "t-btn-grad text-white shadow-md" : "t-secondary hover:t-primary"
                    }`}
                  >
                    {opt.label}
                    <span className="block text-xs font-normal opacity-75 mt-0.5">{opt.hint}</span>
                  </button>
                );
              })}
            </div>

            <p className="text-xs t-muted mt-3">
              {dashboardUI === "new"
                ? "Counter View opens with a severity-ordered list of what needs attention — low stock, overdue payments, undelivered invoices, expiring batches — with the money summary above it."
                : "Classic opens with the count tiles and the revenue report, exactly as before."}
            </p>
          </div>

          {/* ✅ Background Image */}
          <div className={`card p-5 ${onTab("look")}`}>
            <h2 className="font-bold t-primary mb-1">🖼 Background Image</h2>
            <p className="text-xs t-muted mb-4">Upload a custom background image or remove it to use a solid color.</p>
            <div className="flex items-center gap-4">
              {form.bgImage ? (
                <img src={form.bgImage} alt="bg" className="w-24 h-16 rounded-xl object-cover border t-border" />
              ) : (
                <div className="w-24 h-16 rounded-xl flex items-center justify-center text-2xl border border-dashed t-border t-muted">🖼</div>
              )}
              <div className="space-y-2">
                <input ref={bgRef} type="file" accept=".jpg,.jpeg,.png" className="hidden" onChange={handleBgUpload} />
                <Btn size="sm" variant="outline" onClick={() => bgRef.current?.click()} disabled={bgUploading}>{bgUploading ? "Uploading…" : "Upload Image"}</Btn>
                <p className="text-xs text-emerald-500/50 mt-1">JPG/PNG only · Max 1MB</p>
                {form.bgImage && <button onClick={() => { localStorage.removeItem("bgImage_store"); setForm((p) => ({ ...p, bgImage: "" })); if (setBgImageLocal) setBgImageLocal(""); }} className="block text-xs text-red-400 hover:text-red-300 font-medium">Remove Image</button>}
              </div>
            </div>
            {bgError && <p className="text-xs text-red-400 bg-red-900/20 px-3 py-2 rounded-xl border border-red-800/30 mt-2">⚠️ {bgError}</p>}
            <p className="text-xs t-muted mt-3">Click <strong>Save Settings</strong> above to apply.</p>
          </div>

          {/* ✅ Full Reports Section */}
          <div className={`card p-5 ${onTab("shop")}`}>
            <h2 className="font-bold text-emerald-200 mb-1">📊 Full Reports</h2>
            <p className="text-xs text-emerald-500/50 mb-4">
              Export complete data reports in CSV format for accounting, analysis, or record keeping.
            </p>

            <div className="space-y-3">
              {/* Customers Report */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-emerald-700/30 bg-emerald-900/20">
                <div className="flex items-center gap-3">
                  <span className="text-lg">👥</span>
                  <div>
                    <p className="text-sm font-semibold text-emerald-200">Customers Report</p>
                    <p className="text-xs text-emerald-500/50">{customers.length} customers</p>
                  </div>
                </div>
                <Btn size="sm" variant="outline" onClick={() => {
                  const headers = ["Name", "Phone", "Address", "GST No", "Total Purchased", "Total Paid", "Due Amount", "Created Date"];
                  const rows = customers.map(c => {
                    const custInvs = invoices.filter(i => i.customerId === c.id);
                    const totalPurchased = custInvs.reduce((s, i) => s + (i.total || 0), 0);
                    const totalPaid = custInvs.reduce((s, i) => s + (i.paidAmount || 0), 0);
                    return [c.name || "", c.phone || "", c.address || "", c.gstNo || "", totalPurchased.toFixed(2), totalPaid.toFixed(2), (totalPurchased - totalPaid).toFixed(2), c.createdAt || ""];
                  });
                  exportCSV(`customers_report_${today()}.csv`, headers, rows);
                }}>
                  📥 Export CSV
                </Btn>
              </div>

              {/* Items Report */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-emerald-700/30 bg-emerald-900/20">
                <div className="flex items-center gap-3">
                  <span className="text-lg">📦</span>
                  <div>
                    <p className="text-sm font-semibold text-emerald-200">Items / Inventory Report</p>
                    <p className="text-xs text-emerald-500/50">{items.length} items</p>
                  </div>
                </div>
                <Btn size="sm" variant="outline" onClick={() => {
                  const headers = ["Name", "Category", "Company", "HSN", "Unit", "Stock", "Buy Price", "Sell Price", "Expiry Date", "Inventory Value"];
                  const rows = items.map(it => [it.name || "", it.category || "", it.company || "", it.hsn || "", it.unit || "", it.stock ?? 0, it.buyPrice ?? 0, it.price ?? 0, it.expiryDate || "", ((it.stock || 0) * (it.buyPrice || 0)).toFixed(2)]);
                  exportCSV(`items_report_${today()}.csv`, headers, rows);
                }}>
                  📥 Export CSV
                </Btn>
              </div>

              {/* Invoices Report */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-emerald-700/30 bg-emerald-900/20">
                <div className="flex items-center gap-3">
                  <span className="text-lg">🧾</span>
                  <div>
                    <p className="text-sm font-semibold text-emerald-200">Invoices / Sales Report</p>
                    <p className="text-xs text-emerald-500/50">{invoices.length} invoices</p>
                  </div>
                </div>
                <Btn size="sm" variant="outline" onClick={() => {
                  const headers = ["Invoice No", "Date", "Customer", "Items", "Subtotal", "Discount", "Tax", "Total", "Paid Amount", "Due Amount", "Status"];
                  const rows = invoices.map(inv => {
                    const cust = customers.find(c => c.id === inv.customerId);
                    const itemCount = (inv.items || []).length;
                    const due = (inv.total || 0) - (inv.paidAmount || 0);
                    const status = due <= 0 ? "Paid" : "Pending";
                    return [inv.invoiceNo || "", inv.date || "", cust?.name || "", itemCount, (inv.subtotal || 0).toFixed(2), (inv.discount || 0).toFixed(2), (inv.tax || 0).toFixed(2), (inv.total || 0).toFixed(2), (inv.paidAmount || 0).toFixed(2), due.toFixed(2), status];
                  });
                  exportCSV(`invoices_report_${today()}.csv`, headers, rows);
                }}>
                  📥 Export CSV
                </Btn>
              </div>

              {/* Purchases Report */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-emerald-700/30 bg-emerald-900/20">
                <div className="flex items-center gap-3">
                  <span className="text-lg">🛒</span>
                  <div>
                    <p className="text-sm font-semibold text-emerald-200">Purchases Report</p>
                    <p className="text-xs text-emerald-500/50">{purchases.length} purchases</p>
                  </div>
                </div>
                <Btn size="sm" variant="outline" onClick={() => {
                  const headers = ["Purchase No", "Date", "Vendor", "Category", "Items", "Total", "Notes"];
                  const rows = purchases.map(p => {
                    const pItems = purchaseItems.filter(pi => pi.purchaseId === p.id);
                    return [p.purchaseNo || "", p.date || "", p.vendor || "", p.category || "", pItems.length, (p.total || 0).toFixed(2), p.notes || ""];
                  });
                  exportCSV(`purchases_report_${today()}.csv`, headers, rows);
                }}>
                  📥 Export CSV
                </Btn>
              </div>

              {/* Sales Summary Report */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-emerald-700/30 bg-emerald-900/20">
                <div className="flex items-center gap-3">
                  <span className="text-lg">💰</span>
                  <div>
                    <p className="text-sm font-semibold text-emerald-200">Sales Summary Report</p>
                    <p className="text-xs text-emerald-500/50">Revenue, costs & profits by item</p>
                  </div>
                </div>
                <Btn size="sm" variant="outline" onClick={() => {
                  const itemStats = {};
                  invoices.forEach(inv => {
                    (inv.items || []).forEach(it => {
                      const key = it.itemId || it.name;
                      if (!itemStats[key]) itemStats[key] = { name: it.name, qtySold: 0, revenue: 0, cost: 0 };
                      itemStats[key].qtySold += it.qty || 0;
                      itemStats[key].revenue += (it.qty || 0) * (it.price || 0);
                      itemStats[key].cost += (it.qty || 0) * (it.buyPrice || 0);
                    });
                  });
                  const headers = ["Item Name", "Qty Sold", "Revenue", "Cost", "Profit", "Margin %"];
                  const rows = Object.values(itemStats).map(s => {
                    const profit = s.revenue - s.cost;
                    const margin = s.revenue > 0 ? ((profit / s.revenue) * 100).toFixed(1) : "0";
                    return [s.name, s.qtySold, s.revenue.toFixed(2), s.cost.toFixed(2), profit.toFixed(2), margin + "%"];
                  });
                  exportCSV(`sales_summary_${today()}.csv`, headers, rows);
                }}>
                  📥 Export CSV
                </Btn>
              </div>

              {/* Payment History Report */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-emerald-700/30 bg-emerald-900/20">
                <div className="flex items-center gap-3">
                  <span className="text-lg">💳</span>
                  <div>
                    <p className="text-sm font-semibold text-emerald-200">Payment History Report</p>
                    <p className="text-xs text-emerald-500/50">All recorded payments</p>
                  </div>
                </div>
                <Btn size="sm" variant="outline" onClick={() => {
                  const headers = ["Date", "Invoice No", "Customer", "Amount", "Payment Method", "Notes"];
                  const rows = [];
                  invoices.forEach(inv => {
                    const cust = customers.find(c => c.id === inv.customerId);
                    (inv.payments || []).forEach(p => {
                      rows.push([p.date || "", inv.invoiceNo || "", cust?.name || "", (p.amount || 0).toFixed(2), p.method || "Cash", p.notes || ""]);
                    });
                  });
                  rows.sort((a, b) => new Date(b[0]) - new Date(a[0]));
                  exportCSV(`payment_history_${today()}.csv`, headers, rows);
                }}>
                  📥 Export CSV
                </Btn>
              </div>

              {/* Full Data Export */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-amber-700/30 bg-amber-900/10 mt-4">
                <div className="flex items-center gap-3">
                  <span className="text-lg">📁</span>
                  <div>
                    <p className="text-sm font-semibold text-amber-300">Complete Data Export (JSON)</p>
                    <p className="text-xs text-amber-500/50">All data for backup or migration</p>
                  </div>
                </div>
                <Btn size="sm" onClick={downloadLocalBackup}>
                  📥 Export JSON
                </Btn>
              </div>
            </div>

            <p className="text-xs text-emerald-500/50 mt-4">
              💡 CSV files can be opened in Excel, Google Sheets, or any spreadsheet application.
            </p>
          </div>
        </div>

        {/* Right Column */}
        <div className="contents">
          {/* App Updates */}
          <div className={wrapTab("system")}><UpdateSettings /></div>

          {/* Data Storage Info */}
          <div className={`card p-5 ${onTab("data")}`}>
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <h2 className="font-bold text-emerald-200 mb-1">💾 Data Storage & Cloud Sync</h2>
                <p className="text-xs text-emerald-500/50">
                  Data is stored locally and (optionally) synced to your own Firebase Firestore for cross-device access.
                </p>
              </div>
              <Btn size="sm" variant="outline" onClick={() => setShowFirebaseSetup(true)}>
                ⚙️ Setup Firebase
              </Btn>
            </div>
          </div>

          {showFirebaseSetup && (
            <Modal title="🔥 Firebase Cloud Sync" onClose={() => setShowFirebaseSetup(false)} size="lg">
              <FirebaseSyncSettings onClose={() => setShowFirebaseSetup(false)} />
            </Modal>
          )}


          {/* ── Licence ──────────────────────────────────────────────────
              Above the backup section because it is the thing with a deadline
              on it. Store Settings is manager-only, which is the right gate:
              a renewal key is a commercial document, not a counter task. */}
          <div className={wrapTab("system")}>
            <LicenseRenewal
              status={licenseStatus}
              onRenewed={onLicenseRenewed}
              storeName={storeInfo?.name}
            />
          </div>

          {/* ✅ Local Backup Section - Always available */}
          <div className={wrapTab("data")}>
          <LocalBackupSection 
              customers={customers}
              items={items}
              invoices={invoices}
              users={users}
              activity={activity}
              categories={categories}
              companies={companies}
              purchases={purchases}
              purchaseItems={purchaseItems}
              purchaseCategories={purchaseCategories}
              storeInfo={storeInfo}
              setCustomers={setCustomers}
              setItems={setItems}
              setInvoices={setInvoices}
              setUsers={setUsers}
              setActivity={setActivity}
              setCategories={setCategories}
              setCompanies={setCompanies}
              setPurchases={setPurchases}
              setPurchaseItems={setPurchaseItems}
              setPurchaseCategories={setPurchaseCategories}
              setStoreInfo={setStoreInfo}
            />
          </div>

          {/* ✅ SQLite Database Maintenance (Electron only — fully active on Windows) */}
          {window.electronAPI && (
            <div className={`card p-5 ${onTab("system")}`}>
              <h2 className="font-bold text-emerald-300 mb-1">🗄️ SQLite Database</h2>
              <p className="text-xs text-emerald-500/60 mb-4">
                Manual <code>.db</code> file backup, restore, and optimisation.
              </p>

              {!window.electronAPI.useSQLite && (
                <div className="mb-3 p-3 rounded-xl bg-amber-900/20 border border-amber-700/30">
                  <p className="text-xs text-amber-300">
                    ℹ️ SQLite is only active on the Windows build. This panel is read-only here on macOS dev.
                  </p>
                </div>
              )}

              <div className="space-y-3">
                {/* Save .db backup */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-emerald-700/30 bg-emerald-900/20">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-emerald-200">💾 Save Database Backup</p>
                    <p className="text-xs text-emerald-500/60">Pick a folder and save the full <code>.db</code> file.</p>
                  </div>
                  <Btn size="sm" onClick={createSQLiteBackup} disabled={!window.electronAPI.useSQLite}>Save backup</Btn>
                </div>

                {/* Restore .db backup */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-amber-700/30 bg-amber-900/10">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-amber-200">♻️ Restore Database</p>
                    <p className="text-xs text-amber-300/70">Load a <code>.db</code> file. Replaces ALL current data.</p>
                  </div>
                  <Btn size="sm" variant="outline" onClick={restoreSQLiteBackup} disabled={!window.electronAPI.useSQLite}>Restore</Btn>
                </div>

                {/* Vacuum */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-emerald-700/30 bg-emerald-900/20">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-emerald-200">⚡ Optimise Database</p>
                    <p className="text-xs text-emerald-500/60">Reclaim unused space and rebuild indexes (VACUUM).</p>
                  </div>
                  <Btn size="sm" variant="outline" onClick={vacuumDatabase} disabled={isVacuuming || !window.electronAPI.useSQLite}>
                    {isVacuuming ? 'Optimising…' : 'Optimise'}
                  </Btn>
                </div>
              </div>

              <p className="text-xs text-emerald-500/50 mt-3">
                💡 The app also runs <strong>automatic</strong> backups (see card below). Use this for one-off backups to a USB / Dropbox / shared drive.
              </p>
            </div>
          )}

          {/* ✅ Auto-Backup Section (Windows / Electron only) */}
          <div className={wrapTab("data")}><AutoBackupSection /></div>

          {/* ✅ Restore Section */}
          <div className={`card p-5 ${onTab("data")}`}>
            <h2 className="font-bold text-emerald-300 mb-1">🔄 Restore from Backup</h2>
            <p className="text-xs text-emerald-500/50 mb-3">
              Restore your data from a previously downloaded JSON backup file.
            </p>
            
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleRestoreFile}
            />
            
            {restoreStatus === "idle" && (
              <Btn
                variant="outline"
                onClick={() => restoreInputRef.current?.click()}
              >
                📂 Select Backup File
              </Btn>
            )}

            {restoreStatus === "error" && restoreError && (
              <div className="p-3 rounded-xl bg-red-900/20 border border-red-700/30 mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-red-400">⚠️</span>
                  <span className="text-sm text-red-400 font-semibold">{restoreError}</span>
                </div>
                <Btn variant="outline" size="sm" onClick={() => { setRestoreStatus("idle"); setRestoreError(null); }} className="mt-2">
                  Try Again
                </Btn>
              </div>
            )}

            {restoreStatus === "preview" && restorePreview && (
              <div className="p-4 rounded-xl border border-amber-700/30 bg-amber-900/10">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-amber-400 text-lg">⚠️</span>
                  <span className="text-sm font-bold text-amber-400">Review Backup Before Restoring</span>
                </div>
                
                <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
                  <div className="p-2 rounded-lg bg-emerald-900/20">
                    <span className="text-emerald-500/60">Backup Date:</span>
                    <p className="font-semibold text-emerald-300">{new Date(restorePreview.date).toLocaleString()}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-emerald-900/20">
                    <span className="text-emerald-500/60">Version:</span>
                    <p className="font-semibold text-emerald-300">{restorePreview.version}</p>
                  </div>
                </div>
                
                <p className="text-xs text-emerald-400/70 font-semibold mb-2">Data to Restore:</p>
                <div className="grid grid-cols-4 gap-1.5 mb-4">
                  {Object.entries(restorePreview.counts).map(([key, count]) => (
                    <div key={key} className="text-center p-1.5 rounded-lg bg-emerald-900/30 border border-emerald-700/20">
                      <p className="text-sm font-bold text-emerald-300">{count}</p>
                      <p className="text-[10px] text-emerald-500/50 capitalize">{key}</p>
                    </div>
                  ))}
                </div>
                
                <div className="p-3 rounded-lg bg-red-900/20 border border-red-800/30 mb-3">
                  <p className="text-xs text-red-400 font-semibold">⚠️ Warning: This will REPLACE all your current data!</p>
                  <p className="text-xs text-red-400/70 mt-1">Make sure to download a backup of your current data first.</p>
                </div>
                
                <div className="flex gap-2">
                  <Btn variant="danger" onClick={confirmRestore}>
                    🔄 Yes, Restore Data
                  </Btn>
                  <Btn variant="secondary" onClick={cancelRestore}>
                    Cancel
                  </Btn>
                </div>
              </div>
            )}

            {restoreStatus === "restoring" && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-blue-900/20 border border-blue-700/30">
                <div className="animate-spin text-blue-400">⏳</div>
                <span className="text-sm text-blue-400 font-semibold">Restoring data to Firestore...</span>
              </div>
            )}

            {restoreStatus === "success" && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-900/20 border border-emerald-700/30">
                <span className="text-emerald-400">✓</span>
                <span className="text-sm text-emerald-400 font-semibold">Data restored successfully!</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Auto-Backup Section (Electron / Windows only)
// Reads from window.electronAPI.autoBackup. Hidden on web/macOS dev.
// ─────────────────────────────────────────────────────────────────────────────
function AutoBackupSection() {
  const showToast = useToast();
  const api = typeof window !== 'undefined' ? window.electronAPI?.autoBackup : null;
  const [backups, setBackups] = useState([]);
  const [folder, setFolder] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    if (!api) return;
    setLoading(true);
    try {
      const res = await api.list();
      if (res?.success) {
        setBackups(res.backups || []);
        setFolder(res.folder || '');
      }
    } catch (e) {
      console.warn('auto-backup list failed', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (api) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!api) return null; // hide on browser/macOS dev

  const handleBackupNow = async () => {
    setBusy(true);
    try {
      const res = await api.runNow();
      if (res?.success) {
        showToast('✅ Backup created');
        await refresh();
      } else {
        showToast(`❌ Backup failed: ${res?.error || 'unknown error'}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFolder = async () => {
    try { await api.openFolder(); } catch (_) {}
  };

  const handleRestore = async (b) => {
    const ok = window.confirm(
      `Restore from "${b.name}"?\n\nYour current data will be REPLACED. The app will close after restore — please reopen it.\n\nContinue?`
    );
    if (!ok) return;
    setBusy(true);
    try {
      const res = await api.restore(b.path);
      if (res?.success) {
        showToast('✅ Restored. Closing app — please reopen.');
        setTimeout(() => { try { window.close(); } catch (_) {} }, 1500);
      } else {
        showToast(`❌ Restore failed: ${res?.error || 'unknown error'}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const fmtSize = (n) => {
    if (!n) return '—';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(2)} MB`;
  };

  const fmtDate = (ms) => {
    if (!ms) return '—';
    const d = new Date(ms);
    return d.toLocaleString();
  };

  // Compact form for the table, which lives in one column of the settings
  // layout. The full locale string wrapped onto two lines in a 90px cell, so
  // every row was 49px and five of fourteen backups were visible at a time.
  // Seconds are noise here — two backups in the same minute is not a thing
  // you are choosing between — and the year is in the heading's context.
  const fmtDateShort = (ms) => {
    if (!ms) return '—';
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '—';
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  const last = backups[0];

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-3">
        <div>
          <h2 className="font-bold text-emerald-300 mb-1">🛡️ Automatic Local Backups</h2>
          <p className="text-xs text-emerald-500/60">
            Runs on app start, nightly at 02:00, and on app close. Last 14 backups are kept.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Btn size="sm" variant="outline" onClick={handleOpenFolder}>📂 Open folder</Btn>
          <Btn size="sm" onClick={handleBackupNow} disabled={busy}>
            {busy ? '…' : '💾 Backup now'}
          </Btn>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
        <div className="rounded-xl bg-emerald-900/10 border border-emerald-800/20 p-3">
          <div className="text-[10px] uppercase tracking-wide text-emerald-500/60">Last backup</div>
          <div className="text-sm font-semibold text-emerald-200 mt-1">
            {last ? fmtDate(last.createdAt) : 'No backup yet'}
          </div>
        </div>
        <div className="rounded-xl bg-emerald-900/10 border border-emerald-800/20 p-3">
          <div className="text-[10px] uppercase tracking-wide text-emerald-500/60">Stored backups</div>
          <div className="text-sm font-semibold text-emerald-200 mt-1">{backups.length} / 14</div>
        </div>
        <div className="rounded-xl bg-emerald-900/10 border border-emerald-800/20 p-3">
          <div className="text-[10px] uppercase tracking-wide text-emerald-500/60">Total size</div>
          <div className="text-sm font-semibold text-emerald-200 mt-1">
            {fmtSize(backups.reduce((a, b) => a + (b.size || 0), 0))}
          </div>
        </div>
      </div>

      {folder && (
        <div className="text-[11px] text-emerald-500/50 mb-2 break-all">
          📁 {folder}
        </div>
      )}

      {loading ? (
        <div className="text-xs text-emerald-500/60 py-3">Loading…</div>
      ) : backups.length === 0 ? (
        <div className="text-xs text-emerald-500/60 py-3">
          No backups yet. One will be created automatically shortly after startup.
        </div>
      ) : (
        // The log scrolls INSIDE the card. Fourteen rows laid out full-length
        // made this card 1069px tall beside a 110px neighbour — nearly eight
        // hundred pixels of dead column on the widest tab. A backup list is a
        // log: you read the top of it and reach for the rest.
        // overflow-AUTO, not overflow-y: the table is wider than one column of
        // the settings layout, and capping only the height let it spill out of
        // the card with the Restore buttons cut off at the edge.
        <div className="max-h-72 overflow-auto rounded-xl border t-border">
          <table className="w-full text-xs table-fixed">
            <thead className="bg-emerald-900/20">
              <tr className="text-left">
                <th className="px-3 py-2 font-semibold text-emerald-300">Created</th>
                <th className="px-3 py-2 font-semibold text-emerald-300">Type</th>
                <th className="px-3 py-2 font-semibold text-emerald-300">Size</th>
                <th className="px-3 py-2 font-semibold text-emerald-300 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {backups.map((b) => (
                <tr key={b.path} className="border-t border-emerald-800/15">
                  <td className="px-3 py-2 text-emerald-200 whitespace-nowrap" title={fmtDate(b.createdAt)}>{fmtDateShort(b.createdAt)}</td>
                  {/* The reason, not the filename. Truncated to the column
                      width the name read "agristo…", which tells you nothing;
                      every backup is called agristore_<date>_<reason>.db, so
                      the date is already the column to its left and the tail
                      is the only part that distinguishes one from another.
                      Full filename on hover. */}
                  <td className="px-3 py-2 text-emerald-400/80 text-[11px] whitespace-nowrap" title={b.name}>
                    {(b.name.match(/_([a-z-]+)\.db$/i) || [, '—'])[1]}
                  </td>
                  <td className="px-3 py-2 text-emerald-300/80">{fmtSize(b.size)}</td>
                  <td className="px-3 py-2 text-right">
                    <Btn size="xs" variant="outline" onClick={() => handleRestore(b)} disabled={busy}>
                      Restore
                    </Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-3 p-3 rounded-xl bg-amber-900/10 border border-amber-800/20">
        <p className="text-[11px] text-amber-300/70">
          ⚠️ Restoring will replace your current data and close the app. Reopen the app to continue.
        </p>
      </div>
    </div>
  );
}

export default StoreSettingsPage;
