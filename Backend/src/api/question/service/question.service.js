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

// *******************************************
// START: Semantic search service, by RG for task 11
// *******************************************

// These two imports sit here, at the bottom, so the team's top lines stay
// untouched. JavaScript reads all imports first, wherever they are.
import { GoogleGenAI } from '@google/genai';
import { ServiceUnavailableError } from '../../../utils/errors/index.js';

// Step A: turn the typed words into a vector (a list of numbers) with Gemini.
// taskType 'RETRIEVAL_QUERY' tells Gemini: "these words are a search".
export const searchEmbedText = async text => {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const response = await ai.models.embedContent({
      model: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
      contents: text,
      config: { taskType: 'RETRIEVAL_QUERY' },
    });

    // Gemini gives a list of embeddings. We sent one text, so we take the first.
    return response.embeddings[0].values;
  } catch (error) {
    // The real reason goes to the terminal. The user gets a safe message.
    console.error('Gemini embedding failed:', error.message);
    throw new ServiceUnavailableError(
      'Could not understand the search text right now. Please try again.',
    );
  }
};

// Step B: compare two vectors (two lists of numbers).
// Score near 1 = very alike. Score near 0 = not alike.
export const searchCosineScore = (a, b) => {
  // Lists of different size cannot be compared.
  if (a.length !== b.length) return 0;

  let dot = 0; // multiply matching numbers, then add them up
  let lengthA = 0; // size of the first vector
  let lengthB = 0; // size of the second vector

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    lengthA += a[i] * a[i];
    lengthB += b[i] * b[i];
  }

  // A vector with no size cannot be compared.
  if (lengthA === 0 || lengthB === 0) return 0;

  return dot / (Math.sqrt(lengthA) * Math.sqrt(lengthB));
};

// MySQL may give the vector as text or as a list.
// This makes sure we always get a list.
const searchToVector = value =>
  typeof value === 'string' ? JSON.parse(value) : value;

// Step C: get every saved vector that is ready to use.
const searchGetReadyVectors = async () =>
  safeExecute(
    `SELECT question_id, embedding
     FROM question_vectors
     WHERE status = 'ready'`,
    [],
  );

// Step D: get title, author, and answer count for the best questions.
const searchGetQuestionDetails = async questionIds => {
  // No ids means nothing to fetch.
  if (questionIds.length === 0) return [];

  // One "?" for each id. Three ids make: ?, ?, ?
  const marks = questionIds.map(() => '?').join(', ');

  return safeExecute(
    `SELECT q.question_id, q.question_hash, q.title, q.content,
            q.created_at, q.updated_at,
            u.user_id, u.first_name, u.last_name,
            (SELECT COUNT(*) FROM answers a
             WHERE a.question_id = q.question_id) AS answer_count
     FROM questions q
     JOIN users u ON u.user_id = q.user_id
     WHERE q.question_id IN (${marks})`,
    questionIds,
  );
};

// Main function: finds saved questions that match the typed words.
export const searchQuestionsSemanticService = async (
  queryText,
  k,
  threshold,
) => {
  // 1. Turn the typed words into a vector.
  const queryVector = await searchEmbedText(queryText);

  // 2. Get all the saved vectors.
  const savedVectors = await searchGetReadyVectors();

  // 3. Give each saved question a score.
  const scored = savedVectors.map(row => ({
    questionId: row.question_id,
    score: searchCosineScore(queryVector, searchToVector(row.embedding)),
  }));

  // 4. Keep scores at or above the threshold, best first, only k of them.
  const best = scored
    .filter(item => item.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);

  // 5. Get the full details for the best ones.
  const details = await searchGetQuestionDetails(
    best.map(item => item.questionId),
  );

  // 6. Build the final list, best first, in the shape the task asks for.
  return best.map(item => {
    const q = details.find(d => d.question_id === item.questionId);

    return {
      id: q.question_id,
      questionHash: q.question_hash,
      title: q.title,
      content: q.content,
      answerCount: Number(q.answer_count),
      createdAt: q.created_at,
      updatedAt: q.updated_at,
      author: {
        id: q.user_id,
        firstName: q.first_name,
        lastName: q.last_name,
      },
      score: Number(item.score.toFixed(6)), // 6 decimals, like the task
    };
  });
};

// *******************************************
// END: Semantic search service, by RG for task 11
// *******************************************

