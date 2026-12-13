import { apiClient } from "../services/core/api.client.js";

/**
 * Returns 1–2 uppercase initials for a user object, falling back to email or "?".
 *
 * @param {object|null|undefined} user
 * @returns {string}
 */
export function getUserInitials(user) {
  if (!user || typeof user !== "object") {
    return "?";
  }

  const first = String(user.firstName ?? user.first_name ?? "").trim();
  const last = String(user.lastName ?? user.last_name ?? "").trim();

  if (first && last) {
    return `${first[0]}${last[0]}`.toUpperCase();
  }
  if (first) {
    return first[0].toUpperCase();
  }
  if (last) {
    return last[0].toUpperCase();
  }

  const email = String(user.email ?? "").trim();
  if (email) {
    return email[0].toUpperCase();
  }

  return "?";
}

function upgradeInsecureUrl(url) {
  if (
    typeof window !== "undefined" &&
    window.location?.protocol === "https:" &&
    /^http:\/\//i.test(url) &&
    !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(url)
  ) {
    return url.replace(/^http:\/\//i, "https://");
  }
  return url;
}

/**
 * Resolves a stored/preview avatar string into a safe image URL.
 *
 * @param {string|null|undefined} rawAvatar
 * @returns {string}
 */
export function resolveAvatarUrl(rawAvatar) {
  if (typeof rawAvatar !== "string") {
    return "";
  }

  const trimmed = rawAvatar.trim();
  if (!trimmed) {
    return "";
  }

  if (/^(blob:|data:)/i.test(trimmed)) {
    return trimmed;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return upgradeInsecureUrl(trimmed);
  }

  const base = String(apiClient?.defaults?.baseURL || "").replace(/\/+$/, "");
  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (!base) {
    return normalizedPath;
  }

  return upgradeInsecureUrl(`${base}${normalizedPath}`);
}
