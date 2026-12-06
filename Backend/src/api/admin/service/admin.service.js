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

// ----------------------------------------------------------------------------
// Overview: platform statistics
// ----------------------------------------------------------------------------

export const ACTIVITY_DAYS = 14;

/**
 * Builds the list of the last `days` calendar days (YYYY-MM-DD, oldest first)
 * and fills in counts from SQL rows shaped like { day, total }.
 * Days with no activity get 0 so the chart has no gaps.
 */
export const fillDailySeries = (rows, days = ACTIVITY_DAYS, today = new Date()) => {
  const counts = new Map(rows.map(r => [String(r.day), Number(r.total)]));
  const series = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
    series.push({ date: key, count: counts.get(key) ?? 0 });
  }
  return series;
};

const dailyCountsSql = table =>
  `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS total
   FROM ${table}
   WHERE created_at >= CURDATE() - INTERVAL ${ACTIVITY_DAYS - 1} DAY
   GROUP BY day`;

/**
 * Returns headline numbers and a 14-day activity series for the Overview tab.
 */
export const getStatsService = async () => {
  const [[totals], questionRows, answerRows] = await Promise.all([
    safeExecute(
      `SELECT
         (SELECT COUNT(*) FROM users) AS totalUsers,
         (SELECT COUNT(*) FROM users WHERE created_at >= NOW() - INTERVAL 7 DAY) AS newUsersThisWeek,
         (SELECT COUNT(*) FROM users WHERE is_suspended = 1) AS suspendedUsers,
         (SELECT COUNT(*) FROM users WHERE role IN ('moderator', 'super_admin')) AS staffMembers,
         (SELECT COUNT(*) FROM questions) AS totalQuestions,
         (SELECT COUNT(*) FROM questions q
            WHERE NOT EXISTS (SELECT 1 FROM answers a WHERE a.question_id = q.question_id)
         ) AS unansweredQuestions,
         (SELECT COUNT(*) FROM answers) AS totalAnswers,
         (SELECT COUNT(*) FROM documents) AS totalDocuments`,
      [],
    ),
    safeExecute(dailyCountsSql("questions"), []),
    safeExecute(dailyCountsSql("answers"), []),
  ]);

  const questions = fillDailySeries(questionRows);
  const answers = fillDailySeries(answerRows);

  return {
    totals: Object.fromEntries(
      Object.entries(totals).map(([key, value]) => [key, Number(value)]),
    ),
    activity: questions.map((q, i) => ({
      date: q.date,
      questions: q.count,
      answers: answers[i].count,
    })),
  };
};
