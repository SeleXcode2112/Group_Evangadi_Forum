import { safeExecute } from '../../../../db/config.js';
import { LIST_QUESTIONS_MAX_LIMIT } from '../validations/question.validation.js';

export const LIST_QUESTIONS_DEFAULT_LIMIT = 20;
export const CONTENT_PREVIEW_LENGTH = 200;

/**
 * Turns raw query-string values into clean, typed options.
 * Assumes the request already passed `listQuestionsValidation`,
 * but still falls back to safe defaults.
 *
 * @param {Object} rawQuery - `req.query`
 * @returns {{ keyword: string, mine: boolean, page: number, limit: number }}
 */
export const parseListQuestionsQuery = (rawQuery = {}) => {
  const keyword = typeof rawQuery.q === 'string' ? rawQuery.q.trim() : '';
  const mine = rawQuery.mine === 'true';

  const page = Number.parseInt(rawQuery.page, 10);
  const limit = Number.parseInt(rawQuery.limit, 10);

  return {
    keyword,
    mine,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    limit:
      Number.isInteger(limit) && limit > 0
        ? Math.min(limit, LIST_QUESTIONS_MAX_LIMIT)
        : LIST_QUESTIONS_DEFAULT_LIMIT,
  };
};

/**
 * Escapes the LIKE wildcards (%, _) and the escape char itself so that
 * a user searching for "50%" matches the literal text "50%".
 *
 * @param {string} value
 * @returns {string}
 */
export const escapeLike = value => value.replace(/[\\%_]/g, char => `\\${char}`);

/**
 * Builds the SQL for listing questions (one page) and for counting all matches.
 * Every user-provided value goes through `?` placeholders. LIMIT/OFFSET are
 * inlined because mysql2's `execute()` rejects placeholders there on MySQL 8;
 * they are integers we computed ourselves, so this is safe.
 *
 * @param {{ keyword: string, mine: boolean, userId?: number, page: number, limit: number }} options
 * @returns {{ listSql: string, countSql: string, params: Array }}
 */
export const buildListQuestionsQuery = ({
  keyword,
  mine,
  userId,
  page,
  limit,
}) => {
  const conditions = [];
  const params = [];

  if (mine) {
    conditions.push('q.user_id = ?');
    params.push(userId);
  }

  if (keyword) {
    const pattern = `%${escapeLike(keyword)}%`;
    conditions.push('(q.title LIKE ? OR q.content LIKE ?)');
    params.push(pattern, pattern);
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(' AND ')}`
    : '';

  const offset = (page - 1) * limit;

  const listSql = `
    SELECT
      q.question_hash,
      q.title,
      LEFT(q.content, ${CONTENT_PREVIEW_LENGTH}) AS content_preview,
      q.created_at,
      q.updated_at,
      u.user_id,
      u.first_name,
      u.last_name,
      (SELECT COUNT(*) FROM answers a WHERE a.question_id = q.question_id) AS answer_count
    FROM questions q
    INNER JOIN users u ON u.user_id = q.user_id
    ${whereClause}
    ORDER BY q.created_at DESC, q.question_id DESC
    LIMIT ${limit} OFFSET ${offset}`;

  const countSql = `
    SELECT COUNT(*) AS total
    FROM questions q
    ${whereClause}`;

  return { listSql, countSql, params };
};

/**
 * Converts a DB row (snake_case) into the API shape (camelCase).
 *
 * @param {Object} row
 * @returns {Object}
 */
export const mapQuestionRow = row => ({
  questionHash: row.question_hash,
  title: row.title,
  contentPreview: row.content_preview,
  answerCount: Number(row.answer_count),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  author: {
    id: row.user_id,
    firstName: row.first_name,
    lastName: row.last_name,
  },
});

/**
 * Lists questions, newest first, with optional keyword search and "mine" filter.
 *
 * @param {Object} options
 * @param {string} [options.keyword] - Text to search in title/content.
 * @param {boolean} [options.mine] - Only the given user's questions.
 * @param {number} options.userId - Logged-in user's id (used when mine = true).
 * @param {number} options.page - 1-based page number.
 * @param {number} options.limit - Page size.
 * @returns {Promise<{ questions: Object[], pagination: Object }>}
 */
export const listQuestionsService = async ({
  keyword = '',
  mine = false,
  userId,
  page,
  limit,
}) => {
  const { listSql, countSql, params } = buildListQuestionsQuery({
    keyword,
    mine,
    userId,
    page,
    limit,
  });

  const [rows, countRows] = await Promise.all([
    safeExecute(listSql, params),
    safeExecute(countSql, params),
  ]);

  const total = Number(countRows[0]?.total ?? 0);

  return {
    questions: rows.map(mapQuestionRow),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};
