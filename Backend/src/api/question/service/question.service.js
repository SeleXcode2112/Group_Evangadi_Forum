
import { safeExecute } from '../../../../db/config.js';
import { NotFoundError } from '../../../utils/errors/index.js';
import { LIST_QUESTIONS_MAX_LIMIT } from '../validations/question.validation.js';

export const LIST_QUESTIONS_DEFAULT_LIMIT = 20;
export const CONTENT_PREVIEW_LENGTH = 200;

/**
 * Calculates the cosine similarity between two numerical vectors.
 *
 * @param {number[]} vecA
 * @param {number[]} vecB
 * @returns {number} Cosine similarity score between -1 and 1 (or 0 if invalid).
 */
export const cosineSimilarity = (vecA, vecB) => {
  if (
    !Array.isArray(vecA) ||
    !Array.isArray(vecB) ||
    vecA.length === 0 ||
    vecA.length !== vecB.length
  ) {
    return 0;
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  if (!normA || !normB) return 0;
  const similarity = dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(-1, Math.min(1, similarity));
};

/**
 * Finds questions similar to the one identified by questionHash.
 *
 * @param {Object} params
 * @param {string} params.questionHash - 16-char hex hash of the source question.
 * @param {number} [params.k] - Max results to return (default from .env or 5).
 * @param {number} [params.threshold] - Min cosine similarity (default from .env or 0.75).
 */
export const getSimilarQuestionsService = async ({
  questionHash,
  k,
  threshold,
}) => {
  const kVal = k ?? (Number(process.env.RECOMMEND_K) || 5);
  const thresholdVal =
    threshold ?? (Number(process.env.RECOMMEND_THRESHOLD) || 0.75);

  // 1. Find source question and its vector embedding
  const [source] = await safeExecute(
    `SELECT q.question_id, qv.embedding
     FROM questions q
     LEFT JOIN question_vectors qv ON q.question_id = qv.question_id
     WHERE q.question_hash = ? LIMIT 1`,
    [questionHash],
  );
  if (!source)
    throw new NotFoundError("Question not found");

  const srcVec = source.embedding;
  if (!srcVec || srcVec.length === 0)
    throw new NotFoundError("Vector embedding not found for this question");

  // 2. Fetch all other ready vectors (excluding source)
  const others = await safeExecute(
    `SELECT question_id, embedding FROM question_vectors
     WHERE question_id != ? AND (status = 'ready' OR status IS NULL)`,
    [source.question_id],
  );

  // 3-4. Score each → filter by threshold → sort descending → take top k
  const scored = others
    .filter((r) => r.embedding?.length)
    .map((r) => ({ id: r.question_id, score: cosineSimilarity(srcVec, r.embedding), }))
    .filter((r) => r.score >= thresholdVal)
    .sort((a, b) => b.score - a.score)
    .slice(0, kVal);

  if (!scored.length) return { data: [], meta };

  // 5. Hydrate: fetch full question details for the matched IDs
  const ids = scored.map((scorer) => scorer.id);
  const placeholders = ids.map(() => "?").join(", ");

  const rows = await safeExecute(
    `SELECT q.question_id,
          q.question_hash,
          q.title,
          q.content,
          q.created_at,
          q.updated_at,
          u.user_id AS author_id, 
          u.first_name,
          u.last_name,
          COUNT(a.answer_id) AS answer_count
     FROM questions q
     JOIN users u        ON q.user_id = u.user_id
     LEFT JOIN answers a ON q.question_id = a.question_id
     WHERE q.question_id IN (${placeholders})
     GROUP BY q.question_id, u.user_id`,
    ids,
  );

  // Build lookup so we can merge details with scores in the right order
  const lookup = Object.fromEntries(rows.map((r) => [r.question_id, r]));

  const data = scored
    .map(({ id, score }) => {
      const r = lookup[id];
      if (!r) return null;
      return {
        id: r.question_id,
        questionHash: r.question_hash,
        title: r.title,
        content: r.content,
        answerCount: Number(r.answer_count) || 0,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        author: {
          id: r.author_id,
          firstName: r.first_name,
          lastName: r.last_name,
        },
        score: Number(score.toFixed(3)),
      };
    })
    .filter(Boolean);

  return {
    data,
    meta: {
      total: data.length,
      k: kVal,
      threshold: thresholdVal,
      query: null,
      questionHash,
    },
};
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
