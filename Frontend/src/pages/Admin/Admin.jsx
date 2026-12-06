/**
 * Admin Console (/admin) — moderators and super admins only.
 *
 * Tabs:
 *  - Overview   : platform statistics + activity chart     (moderator+)
 *  - Users      : search, suspend, change roles             (moderator+, roles = super admin)
 *  - Content    : remove questions / answers                (moderator+)
 *  - Audit log  : history of every staff action             (super admin)
 *
 * The active tab lives in the URL (?tab=users) so it survives a refresh.
 */
import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BarChart3,
  FileWarning,
  History,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { isSuperAdmin } from "../../services/admin/admin.service.js";
import { ConfirmDialog, RoleBadge, Toast } from "./AdminUI.jsx";
import { cx } from "./adminUtils.js";
import OverviewTab from "./tabs/OverviewTab.jsx";
import UsersTab from "./tabs/UsersTab.jsx";
import ContentTab from "./tabs/ContentTab.jsx";
import AuditLogTab from "./tabs/AuditLogTab.jsx";
import styles from "./Admin.module.css";

const ALL_TABS = [
  { id: "overview", label: "Overview", icon: BarChart3, component: OverviewTab },
  { id: "users", label: "Users", icon: Users, component: UsersTab },
  { id: "content", label: "Content", icon: FileWarning, component: ContentTab },
  { id: "audit", label: "Audit log", icon: History, component: AuditLogTab, superAdminOnly: true },
];

export default function Admin() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);

  const tabs = ALL_TABS.filter((t) => !t.superAdminOnly || isSuperAdmin(user));
  const activeTab = tabs.find((t) => t.id === searchParams.get("tab")) || tabs[0];
  const ActiveComponent = activeTab.component;

  const notify = useCallback((message, variant = "success") => {
    setToast({ message, variant, id: Date.now() });
  }, []);
  const closeToast = useCallback(() => setToast(null), []);
  const closeDialog = useCallback(() => setDialog(null), []);
  // A fresh id per dialog remounts ConfirmDialog, clearing its reason field.
  const confirm = useCallback((options) => setDialog({ ...options, id: Date.now() }), []);

  const selectTab = (id) => {
    setSearchParams(id === "overview" ? {} : { tab: id });
  };

  return (
    <div className={styles.admin}>
      <header className={styles.header}>
        <div className={styles.headerMain}>
          <div className={styles.headerIcon}>
            <ShieldCheck size={22} aria-hidden />
          </div>
          <div>
            <h1 className={styles.headerTitle}>Admin Console</h1>
            <p className={styles.headerText}>
              Keep Evangadi Forum safe, helpful and on-topic for every student.
            </p>
          </div>
        </div>
        <RoleBadge role={user?.role} />
      </header>

      <nav className={styles.tabs} role="tablist" aria-label="Admin sections">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === activeTab.id}
            className={cx(styles.tab, tab.id === activeTab.id && styles.tabActive)}
            onClick={() => selectTab(tab.id)}
          >
            <tab.icon size={16} aria-hidden />
            {tab.label}
          </button>
        ))}
      </nav>

      <div role="tabpanel" aria-label={activeTab.label} style={{ display: "contents" }}>
        <ActiveComponent notify={notify} confirm={confirm} />
      </div>

      <ConfirmDialog key={dialog?.id ?? "closed"} dialog={dialog} onClose={closeDialog} />
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
