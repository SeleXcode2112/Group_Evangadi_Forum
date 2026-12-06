/**
 * Small presentational building blocks shared by every Admin Console tab.
 */
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  ShieldAlert,
  X,
} from "lucide-react";
import styles from "./Admin.module.css";

export const ROLE_LABELS = {
  super_admin: "Super Admin",
  moderator: "Moderator",
  user: "Member",
};

export const cx = (...classes) => classes.filter(Boolean).join(" ");

/** "6 Dec 2026" style date. */
export const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

/** "6 Dec 2026, 14:05" style date + time. */
export const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

export const fullName = (person) =>
  [person?.firstName, person?.lastName].filter(Boolean).join(" ") || "Unknown";

/** Same avatar fallback the sidebar uses. */
export const avatarUrl = (person) =>
  person?.avatar ||
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    person?.firstName || "User",
  )}+${encodeURIComponent(person?.lastName || "")}&background=ffedd5&color=c2410c`;

/** Debounces a fast-changing value (search boxes). */
export function useDebouncedValue(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export function RoleBadge({ role }) {
  const variant =
    role === "super_admin"
      ? styles.badgeSuperAdmin
      : role === "moderator"
        ? styles.badgeModerator
        : styles.badgeUser;
  return (
    <span className={cx(styles.badge, variant)}>
      {ROLE_LABELS[role] || ROLE_LABELS.user}
    </span>
  );
}

export function StatusBadge({ suspended }) {
  return (
    <span
      className={cx(
        styles.badge,
        suspended ? styles.badgeSuspended : styles.badgeActive,
      )}
    >
      <span className={styles.badgeDot} aria-hidden />
      {suspended ? "Suspended" : "Active"}
    </span>
  );
}

export function LoadingState({ label = "Loading…" }) {
  return (
    <div className={styles.state} role="status">
      <div className={styles.spinner} aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ title, message }) {
  return (
    <div className={styles.state}>
      <Inbox size={28} className={styles.stateIcon} aria-hidden />
      <strong>{title}</strong>
      {message && <span>{message}</span>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className={cx(styles.state, styles.stateError)} role="alert">
      <AlertTriangle size={26} aria-hidden />
      <span>{message}</span>
      {onRetry && (
        <button type="button" className={styles.button} onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Footer with "Showing x–y of z" and previous / next buttons. */
export function Pager({ meta, onPageChange, disabled }) {
  if (!meta || meta.total === 0) return null;
  const from = (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.page * meta.limit, meta.total);
  return (
    <div className={styles.pager}>
      <span>
        Showing {from}–{to} of {meta.total}
      </span>
      <div className={styles.pagerButtons}>
        <button
          type="button"
          className={styles.button}
          onClick={() => onPageChange(meta.page - 1)}
          disabled={disabled || meta.page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} /> Prev
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => onPageChange(meta.page + 1)}
          disabled={disabled || meta.page >= meta.totalPages}
          aria-label="Next page"
        >
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

/** Bottom-right notification that hides itself after 4 seconds. */
export function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(onClose, 4000);
    return () => clearTimeout(id);
  }, [toast, onClose]);

  if (!toast) return null;
  const isError = toast.variant === "error";
  return (
    <div
      className={cx(styles.toast, isError ? styles.toastError : styles.toastSuccess)}
      role={isError ? "alert" : "status"}
    >
      {isError ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
      <span className={styles.toastText}>{toast.message}</span>
      <button
        type="button"
        className={styles.toastClose}
        onClick={onClose}
        aria-label="Dismiss notification"
      >
        <X size={14} />
      </button>
    </div>
  );
}

/**
 * Styled replacement for window.confirm.
 * dialog = { title, message, confirmLabel, tone: "danger"|"primary",
 *            askReason?: boolean, onConfirm: (reason) => Promise<void> }
 */
export function ConfirmDialog({ dialog, onClose }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setReason("");
    setBusy(false);
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog, busy, onClose]);

  if (!dialog) return null;

  const danger = dialog.tone !== "primary";

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await dialog.onConfirm(reason.trim());
      onClose();
    } catch {
      // The caller already showed an error toast; keep the dialog usable.
      setBusy(false);
    }
  };

  return (
    <div
      className={styles.overlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-dialog-title"
      >
        <div
          className={cx(
            styles.dialogIcon,
            danger ? styles.dialogIconDanger : styles.dialogIconPrimary,
          )}
        >
          <ShieldAlert size={22} />
        </div>
        <h2 id="admin-dialog-title" className={styles.dialogTitle}>
          {dialog.title}
        </h2>
        <p className={styles.dialogMessage}>{dialog.message}</p>

        {dialog.askReason && (
          <label className={styles.dialogField}>
            Reason (optional, saved in the audit log)
            <textarea
              className={styles.textarea}
              value={reason}
              maxLength={255}
              onChange={(event) => setReason(event.target.value)}
              placeholder="e.g. Spam, off-topic, abusive language…"
              autoFocus
            />
          </label>
        )}

        <div className={styles.dialogActions}>
          <button
            type="button"
            className={styles.button}
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className={cx(
              styles.button,
              danger ? styles.buttonDangerSolid : styles.buttonPrimary,
            )}
            onClick={handleConfirm}
            disabled={busy}
          >
            {busy ? "Working…" : dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
