/**
 * Plain helper functions shared by the Admin Console tabs.
 */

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
