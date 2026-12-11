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
import { syncUsersReputation } from "../../answer/service/answer.sevice.js";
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
export const escapeLike = value => String(value).replace(/[\\%_]/g, "\\$&");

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

// ----------------------------------------------------------------------------
// Users tab
// ----------------------------------------------------------------------------

/** Converts a users row (snake_case) into the API shape (camelCase). */
export const mapUserRow = row => ({
  id: row.user_id,
  firstName: row.first_name,
  lastName: row.last_name,
  email: row.email,
  username: row.username ?? null,
  avatar: row.avatar ?? null,
  role: row.role,
  isSuspended: Number(row.is_suspended) === 1,
  questionCount: Number(row.question_count ?? 0),
  answerCount: Number(row.answer_count ?? 0),
  createdAt: row.created_at,
});

/**
 * Lists members with optional search (name / email / username),
 * role filter and status filter ("active" | "suspended").
 */
export const listUsersService = async ({ search, role, status, page, limit }) => {
  const pagination = parsePagination({ page, limit });
  const where = [];
  const params = [];

  const keyword = typeof search === "string" ? search.trim() : "";
  if (keyword) {
    const like = `%${escapeLike(keyword)}%`;
    where.push(
      "(CONCAT(u.first_name, ' ', u.last_name) LIKE ? OR u.email LIKE ? OR u.username LIKE ?)",
    );
    params.push(like, like, like);
  }
  if (role && ROLES.includes(role)) {
    where.push("u.role = ?");
    params.push(role);
  }
  if (status === "active" || status === "suspended") {
    where.push("u.is_suspended = ?");
    params.push(status === "suspended" ? 1 : 0);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  // LIMIT/OFFSET are validated integers, inlined because mysql2's execute()
  // does not reliably accept placeholders there.
  const [rows, [{ total }]] = await Promise.all([
    safeExecute(
      `SELECT u.user_id, u.first_name, u.last_name, u.email, u.username, u.avatar,
              u.role, u.is_suspended, u.created_at,
              (SELECT COUNT(*) FROM questions q WHERE q.user_id = u.user_id) AS question_count,
              (SELECT COUNT(*) FROM answers a WHERE a.user_id = u.user_id) AS answer_count
       FROM users u
       ${whereSql}
       ORDER BY u.created_at DESC, u.user_id DESC
       LIMIT ${pagination.limit} OFFSET ${pagination.offset}`,
      params,
    ),
    safeExecute(`SELECT COUNT(*) AS total FROM users u ${whereSql}`, params),
  ]);

  return {
    data: rows.map(mapUserRow),
    meta: buildMeta(pagination, Number(total)),
  };
};

/** Loads the minimal user info needed for permission checks, or throws 404. */
const findUserForUpdate = async (conn, userId) => {
  const [rows] = await conn.execute(
    `SELECT user_id, first_name, last_name, email, role, is_suspended
     FROM users WHERE user_id = ? LIMIT 1 FOR UPDATE`,
    [userId],
  );
  if (rows.length === 0) {
    throw new NotFoundError("User not found.");
  }
  return rows[0];
};

/**
 * Changes a member's role (super admin only — enforced by the route).
 * @param {{ actor: {id:number, role:string}, userId: number, role: string }} input
 */
export const updateUserRoleService = async ({ actor, userId, role }) =>
  withTransaction(async conn => {
    const target = await findUserForUpdate(conn, userId);
    const [[{ superAdminCount }]] = await conn.execute(
      `SELECT COUNT(*) AS superAdminCount FROM users WHERE role = 'super_admin' FOR UPDATE`,
    );

    assertCanChangeRole(
      actor,
      { id: target.user_id, role: target.role },
      role,
      Number(superAdminCount),
    );

    await conn.execute("UPDATE users SET role = ? WHERE user_id = ?", [
      role,
      target.user_id,
    ]);

    await writeAuditLog(conn, {
      actorId: actor.id,
      action: "user.role_changed",
      targetType: "user",
      targetId: target.user_id,
      details: {
        name: `${target.first_name} ${target.last_name}`,
        from: target.role,
        to: role,
      },
    });

    return mapUserRow({ ...target, role });
  });

/**
 * Suspends or reactivates a member.
 * @param {{ actor: {id:number, role:string}, userId: number, suspended: boolean, reason?: string }} input
 */
export const updateUserStatusService = async ({ actor, userId, suspended, reason }) =>
  withTransaction(async conn => {
    const target = await findUserForUpdate(conn, userId);

    assertCanChangeStatus(actor, { id: target.user_id, role: target.role });

    if ((Number(target.is_suspended) === 1) === suspended) {
      throw new BadRequestError(
        suspended ? "This member is already suspended." : "This member is already active.",
      );
    }

    await conn.execute("UPDATE users SET is_suspended = ? WHERE user_id = ?", [
      suspended ? 1 : 0,
      target.user_id,
    ]);

    await writeAuditLog(conn, {
      actorId: actor.id,
      action: suspended ? "user.suspended" : "user.unsuspended",
      targetType: "user",
      targetId: target.user_id,
      details: {
        name: `${target.first_name} ${target.last_name}`,
        ...(reason ? { reason } : {}),
      },
    });

    return mapUserRow({ ...target, is_suspended: suspended ? 1 : 0 });
  });

// ----------------------------------------------------------------------------
// Content tab: questions
// ----------------------------------------------------------------------------

/** Lists questions (newest first) with author and answer count. */
export const listAdminQuestionsService = async ({ search, page, limit }) => {
  const pagination = parsePagination({ page, limit });
  const keyword = typeof search === "string" ? search.trim() : "";
  const like = `%${escapeLike(keyword)}%`;
  const whereSql = keyword
    ? "WHERE (q.title LIKE ? OR q.content LIKE ? OR CONCAT(u.first_name, ' ', u.last_name) LIKE ?)"
    : "";
  const params = keyword ? [like, like, like] : [];

  const [rows, [{ total }]] = await Promise.all([
    safeExecute(
      `SELECT q.question_id, q.question_hash, q.title, q.created_at,
              u.user_id, u.first_name, u.last_name,
              (SELECT COUNT(*) FROM answers a WHERE a.question_id = q.question_id) AS answer_count
       FROM questions q
       JOIN users u ON u.user_id = q.user_id
       ${whereSql}
       ORDER BY q.created_at DESC, q.question_id DESC
       LIMIT ${pagination.limit} OFFSET ${pagination.offset}`,
      params,
    ),
    safeExecute(
      `SELECT COUNT(*) AS total FROM questions q JOIN users u ON u.user_id = q.user_id ${whereSql}`,
      params,
    ),
  ]);

  return {
    data: rows.map(r => ({
      id: r.question_id,
      questionHash: r.question_hash,
      title: r.title,
      answerCount: Number(r.answer_count),
      createdAt: r.created_at,
      author: { id: r.user_id, firstName: r.first_name, lastName: r.last_name },
    })),
    meta: buildMeta(pagination, Number(total)),
  };
};

/** Removes any question (answers, vectors, likes cascade in the database). */
export const deleteAdminQuestionService = async ({ actor, questionId, reason }) =>
  withTransaction(async conn => {
    const [rows] = await conn.execute(
      `SELECT q.question_id, q.title, q.user_id, u.first_name, u.last_name
       FROM questions q JOIN users u ON u.user_id = q.user_id
       WHERE q.question_id = ? LIMIT 1 FOR UPDATE`,
      [questionId],
    );
    if (rows.length === 0) {
      throw new NotFoundError("Question not found.");
    }
    const question = rows[0];

    const [acceptedAuthors] = await conn.execute(
      `SELECT DISTINCT user_id FROM answers WHERE question_id = ? AND COALESCE(is_accepted, 0) = 1`,
      [question.question_id],
    );

    await conn.execute("DELETE FROM questions WHERE question_id = ?", [
      question.question_id,
    ]);

    if (acceptedAuthors.length > 0) {
      await syncUsersReputation(
        acceptedAuthors.map((r) => r.user_id),
        conn,
      );
    }

    await writeAuditLog(conn, {
      actorId: actor.id,
      action: "question.deleted",
      targetType: "question",
      targetId: question.question_id,
      details: {
        title: question.title,
        author: `${question.first_name} ${question.last_name}`,
        ...(reason ? { reason } : {}),
      },
    });

    return { deleted: true, id: question.question_id };
  });

// ----------------------------------------------------------------------------
// Content tab: answers
// ----------------------------------------------------------------------------

export const ANSWER_EXCERPT_LENGTH = 160;

const HTML_ENTITY_MAP = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
};

const ENCODED_HTML_DOC_REGEX =
  /^\s*&lt;(?:p|h[1-6]|ul|ol|pre|blockquote|div)\b[\s\S]*&lt;\/(?:p|h[1-6]|ul|ol|pre|blockquote|div)&gt;\s*$/i;

const decodeHtmlEntities = (value) =>
  value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower in HTML_ENTITY_MAP) return HTML_ENTITY_MAP[lower];
    if (lower.startsWith("#x") || lower.startsWith("#")) {
      const code = lower.startsWith("#x")
        ? Number.parseInt(lower.slice(2), 16)
        : Number.parseInt(lower.slice(1), 10);
      if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
    }
    return match;
  });

/** Converts HTML or Markdown answer content into a plain-text excerpt for the table view. */
export const toExcerpt = (text, max = ANSWER_EXCERPT_LENGTH) => {
  let source = String(text ?? "");
  if (ENCODED_HTML_DOC_REGEX.test(source)) {
    source = decodeHtmlEntities(source);
  }

  const withoutHtml = source
    // Preserve word boundaries across block and break tags before stripping remaining inline tags.
    .replace(/<\/?(?:p|div|br|hr|li|ul|ol|h[1-6]|blockquote|pre|tr|td|th)\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "");

  const plainText = decodeHtmlEntities(withoutHtml)
    .replace(/```[a-z0-9_-]*\s*\n?([\s\S]*?)```/gi, " $1 ")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+•]|\d+[.)])\s+/gm, "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/(^|[^*])\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)/g, "$1$2")
    .replace(/~~([^~\n]+)~~/g, "$1");

  const clean = plainText.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};

/** Lists answers (newest first) with author and parent question. */
export const listAdminAnswersService = async ({ search, page, limit }) => {
  const pagination = parsePagination({ page, limit });
  const keyword = typeof search === "string" ? search.trim() : "";
  const like = `%${escapeLike(keyword)}%`;
  const whereSql = keyword
    ? "WHERE (a.content LIKE ? OR q.title LIKE ? OR CONCAT(u.first_name, ' ', u.last_name) LIKE ?)"
    : "";
  const params = keyword ? [like, like, like] : [];
  const fromSql = `FROM answers a
       JOIN users u ON u.user_id = a.user_id
       JOIN questions q ON q.question_id = a.question_id`;

  const [rows, [{ total }]] = await Promise.all([
    safeExecute(
      `SELECT a.answer_id, a.content, a.is_accepted, a.created_at,
              u.user_id, u.first_name, u.last_name,
              q.question_hash, q.title AS question_title
       ${fromSql}
       ${whereSql}
       ORDER BY a.created_at DESC, a.answer_id DESC
       LIMIT ${pagination.limit} OFFSET ${pagination.offset}`,
      params,
    ),
    safeExecute(`SELECT COUNT(*) AS total ${fromSql} ${whereSql}`, params),
  ]);

  return {
    data: rows.map(r => ({
      id: r.answer_id,
      excerpt: toExcerpt(r.content),
      isAccepted: Number(r.is_accepted) === 1,
      createdAt: r.created_at,
      author: { id: r.user_id, firstName: r.first_name, lastName: r.last_name },
      question: { questionHash: r.question_hash, title: r.question_title },
    })),
    meta: buildMeta(pagination, Number(total)),
  };
};

/** Removes any answer (reactions and comments cascade in the database). */
export const deleteAdminAnswerService = async ({ actor, answerId, reason }) =>
  withTransaction(async conn => {
    const [rows] = await conn.execute(
      `SELECT a.answer_id, a.user_id, COALESCE(a.is_accepted, 0) AS is_accepted,
              a.content, u.first_name, u.last_name, q.title AS question_title
       FROM answers a
       JOIN users u ON u.user_id = a.user_id
       JOIN questions q ON q.question_id = a.question_id
       WHERE a.answer_id = ? LIMIT 1 FOR UPDATE`,
      [answerId],
    );
    if (rows.length === 0) {
      throw new NotFoundError("Answer not found.");
    }
    const answer = rows[0];

    await conn.execute("DELETE FROM answers WHERE answer_id = ?", [answer.answer_id]);

    if (Boolean(answer.is_accepted)) {
      await syncUsersReputation([answer.user_id], conn);
    }

    await writeAuditLog(conn, {
      actorId: actor.id,
      action: "answer.deleted",
      targetType: "answer",
      targetId: answer.answer_id,
      details: {
        excerpt: toExcerpt(answer.content, 80),
        question: answer.question_title,
        author: `${answer.first_name} ${answer.last_name}`,
        ...(reason ? { reason } : {}),
      },
    });

    return { deleted: true, id: answer.answer_id };
  });

// ----------------------------------------------------------------------------
// Audit Log tab
// ----------------------------------------------------------------------------

/** mysql2 may return JSON columns as objects or strings depending on version. */
export const parseDetails = value => {
  if (value === null || value === undefined) return {};
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
};

/** Lists staff actions, newest first, with the name of who did it. */
export const listAuditLogService = async ({ page, limit }) => {
  const pagination = parsePagination({ page, limit });

  const [rows, [{ total }]] = await Promise.all([
    safeExecute(
      `SELECT l.log_id, l.action, l.target_type, l.target_id, l.details, l.created_at,
              u.user_id AS actor_id, u.first_name, u.last_name, u.role AS actor_role
       FROM admin_audit_log l
       LEFT JOIN users u ON u.user_id = l.actor_id
       ORDER BY l.created_at DESC, l.log_id DESC
       LIMIT ${pagination.limit} OFFSET ${pagination.offset}`,
      [],
    ),
    safeExecute("SELECT COUNT(*) AS total FROM admin_audit_log", []),
  ]);

  return {
    data: rows.map(r => ({
      id: Number(r.log_id),
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      details: parseDetails(r.details),
      createdAt: r.created_at,
      actor: r.actor_id
        ? {
            id: r.actor_id,
            firstName: r.first_name,
            lastName: r.last_name,
            role: r.actor_role,
          }
        : null,
    })),
    meta: buildMeta(pagination, Number(total)),
  };
};
