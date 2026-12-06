/**
 * Audit Log tab (super admin only): a readable history of every staff action.
 */
import { useCallback, useEffect, useState } from "react";
import { Ban, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import {
  adminService,
  getAdminErrorMessage,
} from "../../../services/admin/admin.service.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Pager,
  ROLE_LABELS,
  RoleBadge,
  cx,
  formatDateTime,
  fullName,
} from "../AdminUI.jsx";
import styles from "../Admin.module.css";

/** Turns one log entry into an icon + human sentence. */
export const describeAction = (entry) => {
  const d = entry.details || {};
  switch (entry.action) {
    case "user.role_changed":
      return {
        icon: ShieldCheck,
        tone: styles.auditIconRole,
        text: `Changed ${d.name || "a member"}'s role from ${ROLE_LABELS[d.from] || d.from} to ${ROLE_LABELS[d.to] || d.to}`,
      };
    case "user.suspended":
      return {
        icon: Ban,
        tone: styles.auditIconSuspend,
        text: `Suspended ${d.name || "a member"}`,
      };
    case "user.unsuspended":
      return {
        icon: RotateCcw,
        tone: styles.auditIconRestore,
        text: `Reactivated ${d.name || "a member"}`,
      };
    case "question.deleted":
      return {
        icon: Trash2,
        tone: styles.auditIconDelete,
        text: `Removed question “${d.title || `#${entry.targetId}`}” by ${d.author || "unknown"}`,
      };
    case "answer.deleted":
      return {
        icon: Trash2,
        tone: styles.auditIconDelete,
        text: `Removed an answer by ${d.author || "unknown"}${d.question ? ` on “${d.question}”` : ""}`,
      };
    default:
      return {
        icon: ShieldCheck,
        tone: styles.auditIconRole,
        text: `${entry.action} on ${entry.targetType} #${entry.targetId}`,
      };
  }
};

export default function AuditLogTab() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setResult(await adminService.listAuditLog({ page, limit: 15 }));
    } catch (err) {
      setError(getAdminErrorMessage(err, "Could not load the audit log."));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = result?.data ?? [];

  return (
    <section className={styles.card}>
      <div className={styles.cardHeader}>
        <div>
          <h2 className={styles.cardTitle}>Audit log</h2>
          <p className={styles.cardSubtitle}>
            Every role change, suspension and removal made by staff, newest first.
          </p>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading && !result ? (
        <LoadingState label="Loading audit log…" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No staff actions yet"
          message="Role changes, suspensions and removals will appear here."
        />
      ) : (
        <div className={styles.tableWrap} aria-busy={loading}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Action</th>
                <th className={styles.hideSm}>By</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry) => {
                const { icon: Icon, tone, text } = describeAction(entry);
                return (
                  <tr key={entry.id}>
                    <td>
                      <div className={styles.auditAction}>
                        <span className={cx(styles.auditIcon, tone)}>
                          <Icon size={15} aria-hidden />
                        </span>
                        <div>
                          <p className={styles.auditText}>{text}</p>
                          {entry.details?.reason && (
                            <p className={styles.auditReason}>Reason: {entry.details.reason}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className={styles.hideSm}>
                      {entry.actor ? (
                        <div className={styles.person}>
                          <span className={styles.personName}>{fullName(entry.actor)}</span>
                          <RoleBadge role={entry.actor.role} />
                        </div>
                      ) : (
                        <span className={styles.cellMuted}>Deleted account</span>
                      )}
                    </td>
                    <td className={styles.cellMuted}>{formatDateTime(entry.createdAt)}</td>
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
