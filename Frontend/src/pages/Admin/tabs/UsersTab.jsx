/**
 * Users tab: search members, filter by role / status, change roles
 * (super admin only) and suspend / reactivate accounts.
 *
 * The buttons are hidden or disabled for actions the backend would reject,
 * but the backend is still the real gatekeeper.
 */
import { useCallback, useEffect, useState } from "react";
import { Ban, RotateCcw, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../../contexts/AuthContext.jsx";
import {
  adminService,
  getAdminErrorMessage,
  isSuperAdmin,
} from "../../../services/admin/admin.service.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Pager,
  ROLE_LABELS,
  RoleBadge,
  StatusBadge,
  avatarUrl,
  cx,
  formatDate,
  fullName,
  useDebouncedValue,
} from "../AdminUI.jsx";
import styles from "../Admin.module.css";

const RANK = { user: 0, moderator: 1, super_admin: 2 };
const STATUS_FILTERS = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
];

export default function UsersTab({ notify, confirm }) {
  const { user: me } = useAuth();
  const canManageRoles = isSuperAdmin(me);

  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const debouncedSearch = useDebouncedValue(search);

  // Any filter change sends the list back to page 1.
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, role, status]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await adminService.listUsers({
        search: debouncedSearch || undefined,
        role: role || undefined,
        status: status || undefined,
        page,
        limit: 10,
      });
      setResult(data);
    } catch (err) {
      setError(getAdminErrorMessage(err, "Could not load members."));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, role, status, page]);

  useEffect(() => {
    load();
  }, [load]);

  const replaceUser = (updated) =>
    setResult((prev) =>
      prev
        ? {
            ...prev,
            data: prev.data.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)),
          }
        : prev,
    );

  const askRoleChange = (member, newRole) => {
    if (newRole === member.role) return;
    confirm({
      title: `Make ${fullName(member)} a ${ROLE_LABELS[newRole]}?`,
      message:
        newRole === "user"
          ? "They will lose access to the Admin Console immediately."
          : newRole === "super_admin"
            ? "Super Admins have full control, including managing other staff roles."
            : "Moderators can view statistics, suspend members and remove content.",
      confirmLabel: "Change role",
      tone: "primary",
      onConfirm: async () => {
        try {
          const updated = await adminService.updateUserRole(member.id, newRole);
          replaceUser(updated);
          notify(`${fullName(member)} is now a ${ROLE_LABELS[newRole]}.`);
        } catch (err) {
          notify(getAdminErrorMessage(err, "Could not change role."), "error");
          throw err;
        }
      },
    });
  };

  const askStatusChange = (member) => {
    const suspend = !member.isSuspended;
    confirm({
      title: suspend ? `Suspend ${fullName(member)}?` : `Reactivate ${fullName(member)}?`,
      message: suspend
        ? "They will be signed out on their next action and cannot log in until reactivated. Their posts stay visible."
        : "They will be able to log in and post again.",
      confirmLabel: suspend ? "Suspend member" : "Reactivate",
      tone: suspend ? "danger" : "primary",
      askReason: suspend,
      onConfirm: async (reason) => {
        try {
          const updated = await adminService.updateUserStatus(member.id, suspend, reason);
          if (status) {
            // The member no longer matches the active status filter.
            load();
          } else {
            replaceUser(updated);
          }
          notify(suspend ? `${fullName(member)} was suspended.` : `${fullName(member)} was reactivated.`);
        } catch (err) {
          notify(getAdminErrorMessage(err, "Could not update status."), "error");
          throw err;
        }
      },
    });
  };

  const rows = result?.data ?? [];

  return (
    <section className={styles.card}>
      <div className={styles.cardHeader}>
        <div>
          <h2 className={styles.cardTitle}>Members</h2>
          <p className={styles.cardSubtitle}>
            {canManageRoles
              ? "Search members, manage staff roles and account status."
              : "Search members and suspend accounts that break the community rules."}
          </p>
        </div>
        <div className={styles.toolbar}>
          <div className={styles.search}>
            <Search size={16} className={styles.searchIcon} aria-hidden />
            <input
              type="search"
              className={styles.input}
              placeholder="Search name, email or username"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search members"
              maxLength={100}
            />
          </div>
          <select
            className={styles.select}
            value={role}
            onChange={(e) => setRole(e.target.value)}
            aria-label="Filter by role"
          >
            <option value="">All roles</option>
            <option value="user">Members</option>
            <option value="moderator">Moderators</option>
            <option value="super_admin">Super Admins</option>
          </select>
          <div className={styles.segmented} role="group" aria-label="Filter by status">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value || "all"}
                type="button"
                className={cx(styles.segment, status === f.value && styles.segmentActive)}
                onClick={() => setStatus(f.value)}
                aria-pressed={status === f.value}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading && !result ? (
        <LoadingState label="Loading members…" />
      ) : rows.length === 0 ? (
        <EmptyState title="No members found" message="Try a different search or filter." />
      ) : (
        <div className={styles.tableWrap} aria-busy={loading}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Status</th>
                <th className={cx(styles.numeric, styles.hideSm)}>Questions</th>
                <th className={cx(styles.numeric, styles.hideSm)}>Answers</th>
                <th className={styles.hideSm}>Joined</th>
                <th className={styles.numeric}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((member) => {
                const isMe = Number(member.id) === Number(me?.id);
                const canSuspend = !isMe && RANK[member.role] < RANK[me?.role];
                return (
                  <tr key={member.id}>
                    <td>
                      <div className={styles.person}>
                        <img
                          src={avatarUrl(member)}
                          alt=""
                          className={styles.avatar}
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <Link to={`/members/${member.id}`} className={styles.cellTitle}>
                            <span className={styles.personName}>
                              {fullName(member)}
                              {isMe && " (you)"}
                            </span>
                          </Link>
                          <p className={styles.personMeta}>{member.email}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      {canManageRoles && !isMe ? (
                        <select
                          className={styles.select}
                          value={member.role}
                          onChange={(e) => askRoleChange(member, e.target.value)}
                          aria-label={`Role for ${fullName(member)}`}
                        >
                          <option value="user">Member</option>
                          <option value="moderator">Moderator</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                      ) : (
                        <RoleBadge role={member.role} />
                      )}
                    </td>
                    <td>
                      <StatusBadge suspended={member.isSuspended} />
                    </td>
                    <td className={cx(styles.numeric, styles.hideSm)}>{member.questionCount}</td>
                    <td className={cx(styles.numeric, styles.hideSm)}>{member.answerCount}</td>
                    <td className={cx(styles.cellMuted, styles.hideSm)}>
                      {formatDate(member.createdAt)}
                    </td>
                    <td>
                      <div className={styles.actions}>
                        {canSuspend ? (
                          <button
                            type="button"
                            className={cx(
                              styles.button,
                              !member.isSuspended && styles.buttonDanger,
                            )}
                            onClick={() => askStatusChange(member)}
                          >
                            {member.isSuspended ? (
                              <>
                                <RotateCcw size={14} /> Reactivate
                              </>
                            ) : (
                              <>
                                <Ban size={14} /> Suspend
                              </>
                            )}
                          </button>
                        ) : (
                          <span className={styles.cellMuted}>—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pager meta={result?.meta} onPageChange={setPage} disabled={loading} />
    </section>
  );
}
