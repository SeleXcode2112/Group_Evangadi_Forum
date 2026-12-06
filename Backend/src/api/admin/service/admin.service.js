/**
 * ============================================================================
 * ADMIN DASHBOARD SERVICE
 * ============================================================================
 * Business logic for the admin dashboard:
 * - Platform statistics (Overview tab)
 * - User management: list, change role, suspend / unsuspend (Users tab)
 * - Content moderation: list and remove questions / answers (Content tab)
 * - Audit log of every staff action (Audit Log tab)
 *
 * Roles (lowest -> highest): user < moderator < super_admin
 *
 * Safety rules enforced here (never trust the frontend):
 * - Nobody can change their own role or suspend themselves.
 * - Staff can only suspend users with a LOWER role than their own.
 * - The last super admin can never be demoted.
 * - Every write action is recorded in admin_audit_log in the same transaction.
 * ============================================================================
 */

import { db, safeExecute } from "../../../../db/config.js";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../../../utils/errors/index.js";
import { ROLES, roleRank } from "../../../middleware/require-role.js";

export const ADMIN_DEFAULT_LIMIT = 10;
export const ADMIN_MAX_LIMIT = 50;

// ----------------------------------------------------------------------------
// Pure helpers (no database) — exported for unit tests
// ----------------------------------------------------------------------------

/**
 * Turns raw ?page=&limit= query values into safe positive integers.
 * @returns {{ page: number, limit: number, offset: number }}
 */
export const parsePagination = ({ page, limit } = {}) => {
  const p = Number.parseInt(page, 10);
  const l = Number.parseInt(limit, 10);
  const safePage = Number.isInteger(p) && p > 0 ? p : 1;
  const safeLimit =
    Number.isInteger(l) && l > 0
      ? Math.min(l, ADMIN_MAX_LIMIT)
      : ADMIN_DEFAULT_LIMIT;
  return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit };
};

/** Escapes %, _ and \ so user input is matched literally inside LIKE. */
export const escapeLike = value => String(value).replace(/[\%_]/g, "\$&");

/** Builds the { page, limit, total, totalPages } block used in list responses. */
export const buildMeta = ({ page, limit }, total) => ({
  page,
  limit,
  total,
  totalPages: total === 0 ? 0 : Math.ceil(total / limit),
});

/**
 * Decides whether `actor` may suspend / unsuspend `target`.
 * Throws a ForbiddenError / BadRequestError explaining why not.
 */
export const assertCanChangeStatus = (actor, target) => {
  if (Number(actor.id) === Number(target.id)) {
    throw new BadRequestError("You cannot change your own account status.");
  }
  if (roleRank(target.role) >= roleRank(actor.role)) {
    throw new ForbiddenError(
      "You can only suspend members with a lower role than yours.",
    );
  }
};

/**
 * Decides whether `actor` may change `target`'s role to `newRole`.
 * `superAdminCount` is the current number of super admins (for the
 * "last super admin" protection).
 */
export const assertCanChangeRole = (actor, target, newRole, superAdminCount) => {
  if (!ROLES.includes(newRole)) {
    throw new BadRequestError(`Role must be one of: ${ROLES.join(", ")}.`);
  }
  if (Number(actor.id) === Number(target.id)) {
    throw new BadRequestError("You cannot change your own role.");
  }
  if (target.role === newRole) {
    throw new BadRequestError(`This member is already a ${newRole}.`);
  }
  if (
    target.role === "super_admin" &&
    newRole !== "super_admin" &&
    superAdminCount <= 1
  ) {
    throw new BadRequestError("The last super admin cannot be demoted.");
  }
};

// ----------------------------------------------------------------------------
// Database helpers
// ----------------------------------------------------------------------------

/**
 * Runs `work(conn)` inside a transaction so a write and its audit-log entry
 * either both succeed or both roll back.
 */
const withTransaction = async work => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
};

/** Inserts one row into admin_audit_log using the given connection. */
const writeAuditLog = (conn, { actorId, action, targetType, targetId, details }) =>
  conn.execute(
    `INSERT INTO admin_audit_log (actor_id, action, target_type, target_id, details)
     VALUES (?, ?, ?, ?, ?)`,
    [actorId, action, targetType, targetId, JSON.stringify(details ?? {})],
  );
