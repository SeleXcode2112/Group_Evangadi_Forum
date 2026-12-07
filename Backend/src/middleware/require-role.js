/**
 * Role-based access control middleware.
 *
 * Must run AFTER authenticateUser, which loads the caller's current role from
 * the database into req.user.role. Roles are ordered by privilege:
 *
 *   user < moderator < super_admin
 *
 * Usage:
 *   router.get("/stats", authenticateUser, requireRole("moderator"), handler);
 *   // -> allows moderators AND super admins
 */

import { ForbiddenError, UnauthenticatedError } from "../utils/errors/index.js";

export const ROLES = Object.freeze(["user", "moderator", "super_admin"]);

/**
 * Returns the privilege level of a role (higher = more powerful).
 * Unknown roles get -1 so they never pass a check.
 * @param {string} role
 */
export const roleRank = role => ROLES.indexOf(role);

/**
 * @param {string} role
 * @param {string} minimumRole
 * @returns {boolean} true if `role` is at least as powerful as `minimumRole`
 */
export const hasRole = (role, minimumRole) =>
  roleRank(role) >= 0 && roleRank(role) >= roleRank(minimumRole);

/**
 * Creates a middleware that only lets through users whose role is at least
 * `minimumRole`.
 * @param {"user"|"moderator"|"super_admin"} minimumRole
 */
export const requireRole = minimumRole => {
  if (!ROLES.includes(minimumRole)) {
    throw new Error(`requireRole: unknown role "${minimumRole}"`);
  }

  return (req, res, next) => {
    if (!req.user) {
      return next(new UnauthenticatedError("Authentication invalid"));
    }
    if (!hasRole(req.user.role, minimumRole)) {
      return next(
        new ForbiddenError("You do not have permission to perform this action."),
      );
    }
    next();
  };
};
