import { GoogleGenAI } from "@google/genai";
import crypto from "crypto";
import { safeExecute } from "../../../../db/config.js";
import {
    BadRequestError,
    NotFoundError,
    ForbiddenError,
    ServiceUnavailableError,
} from "../../../utils/errors/index.js";
import {
    generateQuestionEmbedding,
    normalizeQuestionText,
    storeQuestionVector,
} from "./vector.service.js";
import { LIST_QUESTIONS_MAX_LIMIT } from "../validations/question.validation.js";
import {
    ensureAnswerReactionsTable,
    ensureAnswerCommentsTable,
    syncUsersReputation,
} from "../../answer/service/answer.sevice.js";

/**
 * ============================================================================
 * QUESTION SERVICE LAYER
 * ============================================================================
 * This service implements the core database queries, calculations, and AI logic
 * for the Question module.
 *
 * Implemented Tasks:
 * - T-09: Create Question & Auto-Embed
 * - T-10: List Questions
 * - T-10: Get Single Question Details
 * - T-11: Find Similar Questions
 * - T-11: Semantic Search Questions
 * - Question deletion, updating, and likes
 * ============================================================================
 */

export const LIST_QUESTIONS_DEFAULT_LIMIT = 20;
export const CONTENT_PREVIEW_LENGTH = 200;

// ============================================================================
// TASK: T-09 - Create Question & Auto-Embed
// ============================================================================

const generateQuestionHash = () => {
    return crypto.randomBytes(8).toString("hex");
};

export const createQuestionWithVectorService = async (payload) => {
    const { userId, title, content } = payload;

    // const insertQuestionSql = `
    //     INSERT INTO questions (question_hash, user_id, title, content)
    //     VALUES (?, ?, ?, ?);
    // `;

    // const questionHash = generateQuestionHash();

    // let questionResult;

    // try {
    //     questionResult = await safeExecute(insertQuestionSql, [
    //         questionHash,
    //         userId,
    //         title,
    //         content,
    //     ]);
    // } catch (error) {
    //     if (error?.code === "ER_NO_REFERENCED_ENTRY") {
    //         throw new BadRequestError("User does not exist.");
    //     }

    //     throw error;
    // }

    // const questionId = questionResult.insertId;

    const questionHash = generateQuestionHash();

    //const questionId = Number(crypto.randomBytes(7).readUIntBE(0, 6)) + 1;
    await safeExecute(
      `
  CREATE TABLE IF NOT EXISTS question_id_sequence (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY
  )
`,
      [],
    );

    await safeExecute(
      `INSERT IGNORE INTO question_id_sequence (id)
   SELECT MAX(question_id) FROM questions`,
      [],
    );

    const idResult = await safeExecute(
      `INSERT INTO question_id_sequence () VALUES ()`,
      [],
    );

    const questionId = Number(idResult.insertId);

    const insertQuestionSql = `
    INSERT INTO questions (question_id, question_hash, user_id, title, content)
    VALUES (?, ?, ?, ?, ?);
`;

    try {
      await safeExecute(insertQuestionSql, [
        questionId,
        questionHash,
        userId,
        title,
        content,
      ]);
    } catch (error) {
      if (error?.code === "ER_NO_REFERENCED_ENTRY") {
        throw new BadRequestError("User does not exist.");
      }

      throw error;
    }

    const creationResult = {
        id: questionId,
        questionHash,
        title,
        content,
        userId,
    };

    const sourceText = normalizeQuestionText({ title, content });

    try {
        const embeddingResult = await generateQuestionEmbedding(sourceText, {
            taskType: "RETRIEVAL_DOCUMENT",
            questionId,
        });

        const embedding = embeddingResult.embedding;

        if (
            !Array.isArray(embedding) ||
            embedding.length === 0 ||
            !embedding.every(
                (value) => typeof value === "number" && Number.isFinite(value),
            )
        ) {
            throw new Error("Embedding must contain only valid numbers.");
        }

        await storeQuestionVector({
            questionId,
            sourceText,
            embedding,
            status: "ready",
        });
    } catch (error) {
        console.error("FAILED TO STORE VECTOR FOR QUESTION");
        console.error("Question ID:", questionId);
        console.error("Operation: question creation");
        console.error("Error:", error?.message || error);
        console.error("=====================================");

        await storeQuestionVector({
            questionId,
            sourceText,
            embedding: [],
            status: "failed",
        }).catch((statusError) => {
            console.error("Failed to store failed vector status:", statusError);
        });
    }

    return {
        question: creationResult,
    };
};

// ============================================================================
// TASK: T-10 - List Questions Query Helpers
// ============================================================================

/**
 * Parses a date-only (YYYY-MM-DD) or ISO-8601 datetime string into a Date
 * representing the inclusive start or end boundary.
 */
export const parseDateBoundary = (value, boundary = "start") => {
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value;
    }
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed) return null;

    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) {
        const [, year, month, day] = dateOnlyMatch.map(Number);
        const dt =
            boundary === "end"
                ? new Date(year, month - 1, day, 23, 59, 59, 999)
                : new Date(year, month - 1, day, 0, 0, 0, 0);
        if (
            dt.getFullYear() !== year ||
            dt.getMonth() !== month - 1 ||
            dt.getDate() !== day
        ) {
            return null;
        }
        return dt;
    }

    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const parseListQuestionsQuery = (rawQuery = {}) => {
    const keywordParam = rawQuery.search ?? rawQuery.q;
    const keyword = typeof keywordParam === "string" ? keywordParam.trim() : "";
    const mine = rawQuery.mine === "true" || rawQuery.mine === true;

    const page = Number.parseInt(rawQuery.page, 10);
    const limit = Number.parseInt(rawQuery.limit, 10);
    const startDate = parseDateBoundary(rawQuery.startDate, "start");
    const endDate = parseDateBoundary(rawQuery.endDate, "end");

    const parsed = {
        keyword,
        mine,
        page: Number.isInteger(page) && page > 0 ? page : 1,
        limit:
            Number.isInteger(limit) && limit > 0
                ? Math.min(limit, LIST_QUESTIONS_MAX_LIMIT)
                : LIST_QUESTIONS_DEFAULT_LIMIT,
    };

    if (startDate) {
        parsed.startDate = startDate;
    }
    if (endDate) {
        parsed.endDate = endDate;
    }

    return parsed;
};

export const escapeLike = (value) =>
    value.replace(/[\\%_]/g, (char) => `\\${char}`);

export const buildListQuestionsQuery = ({
    keyword = "",
    mine = false,
    userId,
    startDate = null,
    endDate = null,
    page = 1,
    limit = LIST_QUESTIONS_DEFAULT_LIMIT,
}) => {
    const conditions = [];
    const params = [];

    if (mine && userId) {
        conditions.push("q.user_id = ?");
        params.push(userId);
    }

    if (keyword) {
        const pattern = `%${escapeLike(keyword)}%`;
        conditions.push("(q.title LIKE ? OR q.content LIKE ?)");
        params.push(pattern, pattern);
    }

    const parsedStart = parseDateBoundary(startDate, "start");
    if (parsedStart) {
        conditions.push("q.created_at >= ?");
        params.push(parsedStart);
    }

    const parsedEnd = parseDateBoundary(endDate, "end");
    if (parsedEnd) {
        conditions.push("q.created_at <= ?");
        params.push(parsedEnd);
    }

    const whereClause = conditions.length
        ? `WHERE ${conditions.join(" AND ")}`
        : "";

    const offset = (page - 1) * limit;

    const listSql = `
        SELECT
            q.question_id AS id,
            q.question_hash,
            q.title,
            q.content,
            LEFT(q.content, ${CONTENT_PREVIEW_LENGTH}) AS content_preview,
            q.created_at,
            q.updated_at,
            u.user_id,
            u.first_name,
            u.last_name,
            u.avatar,
            (SELECT COUNT(*) FROM answers a
             WHERE a.question_id = q.question_id) AS answer_count,
            (SELECT COUNT(*) FROM question_views qv
             WHERE qv.question_id = q.question_id) AS view_count,
            (SELECT COUNT(*) FROM question_likes ql
             WHERE ql.question_id = q.question_id) AS likes_count
        FROM questions q
        INNER JOIN users u ON u.user_id = q.user_id
        ${whereClause}
        ORDER BY q.created_at DESC, q.question_id DESC
        LIMIT ${limit} OFFSET ${offset}
    `;

    const countSql = `
        SELECT COUNT(*) AS total
        FROM questions q
        ${whereClause}
    `;

    return { listSql, countSql, params };
};

/**
 * Maps database rows into the API response format.
 */
export const mapQuestionRow = (row) => {
    const result = {
        questionHash: row.question_hash,
        title: row.title,
        answerCount: Number(row.answer_count || 0),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        author: {
            id: row.user_id,
            firstName: row.first_name,
            lastName: row.last_name,
            avatar: row.avatar,
        },
    };

    if (row.view_count !== undefined) {
        result.viewCount = Number(row.view_count || 0);
    }

    if (row.likes_count !== undefined) {
        result.likesCount = Number(row.likes_count || 0);
    }

    if (row.id !== undefined || row.question_id !== undefined) {
        result.id = row.id ?? row.question_id;
    }

    if (row.content !== undefined) {
        result.content = row.content;
    }

    if (row.content_preview !== undefined) {
        result.contentPreview = row.content_preview;
    }

    return result;
};

// ============================================================================
// TASK: T-10 - List Questions Service
// ============================================================================

export const listQuestionsService = async ({
    keyword = "",
    mine = false,
    userId,
    startDate = null,
    endDate = null,
    page = 1,
    limit = LIST_QUESTIONS_DEFAULT_LIMIT,
}) => {
    await Promise.all([
        ensureQuestionViewsTable(),
        ensureQuestionLikesTable(),
    ]);

    const { listSql, countSql, params } = buildListQuestionsQuery({
        keyword,
        mine,
        userId,
        startDate,
        endDate,
        page,
        limit,
    });

    const [rows, countRows] = await Promise.all([
        safeExecute(listSql, params),
        safeExecute(countSql, params),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    const formatted = rows.map(mapQuestionRow);

    return {
        questions: formatted,
        data: formatted,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit) || 1,
        },
        meta: {
            limit,
            total,
            sortBy: "newest",
            sortOrder: "desc",
        },
    };
};

export const getQuestionsService = listQuestionsService;

// ============================================================================
// TASK: T-10 - Get Single Question Details Service
// ============================================================================

// Cache flag so ensureAnswerReactionsTable() runs only once per server
// process, not on every request. If it fails every call it throws and shows
// "Failed to load question" even when the question exists.
// Cache flags so table existence checks run once per server process
let _answerReactionsTableReady = false;
let _answerCommentsTableReady = false;
let _questionBookmarksTableReady = false;
let _questionViewsTableReady = false;

// Ensure question_views table exists before querying
const ensureQuestionViewsTable = async () => {
  if (_questionViewsTableReady) return;
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS question_views (
      user_id BIGINT NOT NULL,
      question_id BIGINT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, question_id),
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(question_id) ON DELETE CASCADE,
      INDEX idx_question_views_question_id (question_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    [],
  );
  _questionViewsTableReady = true;
};

// Ensure question_bookmarks table exists before querying
const ensureQuestionBookmarksTable = async () => {
  if (_questionBookmarksTableReady) return;
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS question_bookmarks (
      user_id BIGINT NOT NULL,
      question_id BIGINT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, question_id),
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(question_id) ON DELETE CASCADE,
      INDEX idx_question_bookmarks_user_id (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    [],
  );
  _questionBookmarksTableReady = true;
};

export const getSingleQuestionService = async (paramInput) => {
  const questionHash =
    typeof paramInput === "string" ? paramInput : paramInput?.questionHash;
  const userId =
    typeof paramInput === "object" ? (paramInput?.userId ?? null) : null;

    const normalizedAnswerLimit = 100;

    const questionSql = `
        SELECT
            q.question_id AS id,
            q.question_hash AS questionHash,
            q.title,
            q.content,
            q.created_at AS createdAt,
            q.updated_at AS updatedAt,
            u.user_id AS userId,
            u.first_name AS firstName,
            u.last_name AS lastName,
            u.avatar AS avatar,
            COUNT(DISTINCT a.answer_id) AS answerCount
        FROM questions q
        JOIN users u ON u.user_id = q.user_id
        LEFT JOIN answers a ON a.question_id = q.question_id
        WHERE q.question_hash = ?
        GROUP BY q.question_id, u.user_id
    `;

    const questionRows = await safeExecute(questionSql, [questionHash]);

  if (!questionRows || questionRows.length === 0) {
    throw new NotFoundError("Question not found");
  }

  const question = questionRows[0];
  const questionId = question.id;

  // Ensure reactions and comments tables exist (cached once per process)
  if (!_answerReactionsTableReady) {
    await ensureAnswerReactionsTable();
    _answerReactionsTableReady = true;
  }
  if (!_answerCommentsTableReady) {
    await ensureAnswerCommentsTable();
    _answerCommentsTableReady = true;
  }

  // 2. Fetch associated community answers ordered by accepted solution first, then newest, with like/dislike counts
  const answersSql = `
    SELECT
      a.answer_id AS id,
      a.content,
      COALESCE(a.is_accepted, 0) AS isAccepted,
      a.created_at AS createdAt,
      a.updated_at AS updatedAt,
      au.user_id AS userId,
      au.first_name AS firstName,
      au.last_name AS lastName,
      au.avatar AS avatar,
      COALESCE(au.reputation, 0) AS reputation,
      COALESCE(SUM(CASE WHEN ar.reaction = 'like' THEN 1 ELSE 0 END), 0) AS likesCount,
      COALESCE(SUM(CASE WHEN ar.reaction = 'dislike' THEN 1 ELSE 0 END), 0) AS dislikesCount,
      MAX(CASE WHEN ar.user_id = ? AND ar.reaction = 'like' THEN 1 ELSE 0 END) AS userLiked,
      MAX(CASE WHEN ar.user_id = ? AND ar.reaction = 'dislike' THEN 1 ELSE 0 END) AS userDisliked
    FROM answers a
    JOIN users au ON au.user_id = a.user_id
    LEFT JOIN answer_reactions ar ON ar.answer_id = a.answer_id
    WHERE a.question_id = ?
    GROUP BY a.answer_id, au.user_id
    ORDER BY a.is_accepted DESC, a.created_at DESC
    LIMIT ${normalizedAnswerLimit}
  `;

  const answers = await safeExecute(answersSql, [userId, userId, questionId]);

  // 3. Batch-fetch follow-up comments for all answers in this question
  const commentsByAnswerId = {};
  if (answers.length > 0) {
    const answerIds = answers.map((ans) => ans.id);
    const idPlaceholders = answerIds.map(() => "?").join(", ");
    const commentRows = await safeExecute(
      `SELECT
         c.comment_id AS id,
         c.answer_id AS answerId,
         c.content,
         c.created_at AS createdAt,
         c.updated_at AS updatedAt,
         cu.user_id AS userId,
         cu.first_name AS firstName,
         cu.last_name AS lastName,
         cu.avatar AS avatar
       FROM answer_comments c
       JOIN users cu ON cu.user_id = c.user_id
       WHERE c.answer_id IN (${idPlaceholders})
       ORDER BY c.created_at ASC`,
      answerIds
    );

    // Group comments under their parent answer ID
    for (const row of commentRows) {
      if (!commentsByAnswerId[row.answerId]) {
        commentsByAnswerId[row.answerId] = [];
      }
      commentsByAnswerId[row.answerId].push({
        id: row.id,
        answerId: row.answerId,
        content: row.content,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        author: {
          id: row.userId,
          firstName: row.firstName,
          lastName: row.lastName,
          avatar: row.avatar,
        },
      });
    }
  }

  // 4. Record unique authenticated view & compute viewCount
  await ensureQuestionViewsTable();
  if (userId) {
    await safeExecute(
      `INSERT IGNORE INTO question_views (user_id, question_id) VALUES (?, ?)`,
      [userId, questionId]
    );
  }
  const viewRows = await safeExecute(
    `SELECT COUNT(*) AS viewCount FROM question_views WHERE question_id = ?`,
    [questionId]
  );
  const viewCount = Number(viewRows?.[0]?.viewCount || 0);

  // 5. Check whether the current user bookmarked this question
  await ensureQuestionBookmarksTable();
  let isBookmarked = false;
  if (userId) {
    const bookmarkRows = await safeExecute(
      `SELECT 1 FROM question_bookmarks WHERE user_id = ? AND question_id = ? LIMIT 1`,
      [userId, questionId]
    );
    isBookmarked = Boolean(bookmarkRows && bookmarkRows.length > 0);
  }

  return {
    question: {
      id: question.id,
      questionHash: question.questionHash,
      title: question.title,
      content: question.content,
      answerCount: Number(question.answerCount || 0),
      viewCount,
      isBookmarked,
      createdAt: question.createdAt,
      updatedAt: question.updatedAt,
      author: {
        id: question.userId,
        firstName: question.firstName,
        lastName: question.lastName,
        avatar: question.avatar,
      },
    },
    answers: answers.map((answer) => ({
      id: answer.id,
      content: answer.content,
      isAccepted: Boolean(answer.isAccepted),
      createdAt: answer.createdAt,
      updatedAt: answer.updatedAt,
      likesCount: Number(answer.likesCount || 0),
      dislikesCount: Number(answer.dislikesCount || 0),
      userLiked: Boolean(answer.userLiked),
      userDisliked: Boolean(answer.userDisliked),
      comments: commentsByAnswerId[answer.id] || [],
      author: {
        id: answer.userId,
        firstName: answer.firstName,
        lastName: answer.lastName,
        avatar: answer.avatar,
        reputation: Number(answer.reputation || 0),
      },
    })),
    answersMeta: {
      limit: normalizedAnswerLimit,
      total: answers.length,
    },
  };
};

// Cosine similarity and vector ranking for question matching.
// Measures the directional angle between two vectors: (A · B) / (||A|| * ||B||).
// Angle is preferred over Euclidean distance because text length variations do not
// distort the similarity score. Candidate matches are filtered using a confidence threshold (0.75).

/**
 * Computes Cosine Similarity between two numerical vectors:
 * similarity = (A · B) / (||A|| * ||B||)
 *
 * @param {number[]} vecA
 * @param {number[]} vecB
 * @returns {number} Value between -1.0 and 1.0 (or 0 if invalid)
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
 * Safely parses vector JSON string or returns array.
 */
const toVectorArray = (value) => {
    if (!value) return [];
    if (Array.isArray(value)) return value;

    if (typeof value === "string") {
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    return [];
};

// ============================================================================
// TASK: T-11 - Find Similar Questions Service
// ============================================================================

/**
 * Recommends related questions based on an existing question's vector embedding.
 *
 * @param {Object} params
 * @param {string} params.questionHash - 16-char hex identifier
 * @param {number} [params.k] - Maximum results to return
 * @param {number} [params.threshold] - Minimum similarity score
 */
export const getSimilarQuestionsService = async ({
    questionHash,
    k,
    threshold,
}) => {
    const kVal = k ? Number(k) : Number(process.env.RECOMMEND_K) || 5;

    const thresholdVal =
        threshold !== undefined && threshold !== null
            ? Number(threshold)
            : Number(process.env.RECOMMEND_THRESHOLD) || 0.75;

    // 1. Find source question and its vector embedding.
    const sourceRows = await safeExecute(
        `SELECT q.question_id, qv.embedding
         FROM questions q
         LEFT JOIN question_vectors qv ON q.question_id = qv.question_id
         WHERE q.question_hash = ? LIMIT 1`,
        [questionHash],
    );

    if (!sourceRows || sourceRows.length === 0) {
        throw new NotFoundError("Question not found");
    }

    const source = sourceRows[0];
    const srcVec = toVectorArray(source.embedding);

    if (srcVec.length === 0) {
        throw new NotFoundError("Vector embedding not found for this question");
    }

    // 2. Fetch other ready vectors, excluding the source question.
    const others = await safeExecute(
        `SELECT question_id, embedding
         FROM question_vectors
         WHERE question_id != ?
         AND (status = 'ready' OR status IS NULL)`,
        [source.question_id],
    );

    // 3. Compute cosine similarity for each candidate.
    const scored = others
        .map((row) => ({
            id: row.question_id,
            score: cosineSimilarity(srcVec, toVectorArray(row.embedding)),
        }))
        .filter((row) => row.score >= thresholdVal)
        .sort((a, b) => b.score - a.score)
        .slice(0, kVal);

    if (scored.length === 0) {
        return {
            data: [],
            meta: {
                total: 0,
                k: kVal,
                threshold: thresholdVal,
                query: null,
                questionHash,
            },
        };
    }

    // 4. Fetch question and author details for matching IDs.
    const ids = scored.map((row) => row.id);
    const placeholders = ids.map(() => "?").join(", ");

    const hydratedRows = await safeExecute(
        `SELECT
            q.question_id,
            q.question_hash,
            q.title,
            q.content,
            q.created_at,
            q.updated_at,
            u.user_id AS author_id,
            u.first_name,
            u.last_name,
            u.avatar,
            COUNT(a.answer_id) AS answer_count
         FROM questions q
         JOIN users u ON q.user_id = u.user_id
         LEFT JOIN answers a ON q.question_id = a.question_id
         WHERE q.question_id IN (${placeholders})
         GROUP BY q.question_id, u.user_id`,
        ids,
    );

    const lookup = Object.fromEntries(
        hydratedRows.map((row) => [row.question_id, row]),
    );

    const data = scored
        .map(({ id, score }) => {
            const row = lookup[id];

            if (!row) return null;

            return {
                id: row.question_id,
                questionHash: row.question_hash,
                title: row.title,
                content: row.content,
                answerCount: Number(row.answer_count) || 0,
                createdAt: row.created_at,
                updatedAt: row.updated_at,
                author: {
                    id: row.author_id,
                    firstName: row.first_name,
                    lastName: row.last_name,
                    avatar: row.avatar,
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
};

// ============================================================================
// TASK: T-11 - AI Semantic Search Service
// ============================================================================

export const searchEmbedText = async (text) => {
    const apiKey = process.env.GEMINI_API_KEY || process.env.Gemini_API_KEY;
    if (!apiKey) {
        throw new ServiceUnavailableError(
            "Semantic search AI key is not configured.",
        );
    }

    try {
        const ai = new GoogleGenAI({ apiKey });
        const normalizedText = normalizeQuestionText({ title: text });

        const response = await ai.models.embedContent({
            model: process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001",
            contents: normalizedText || text,
            config: {
                taskType: "RETRIEVAL_QUERY",
                // Must match vector.service.js (768 dims) so cosineSimilarity compares equal-length vectors
                outputDimensionality: 768,
            },
        });

        const values = response?.embeddings?.[0]?.values;
        if (!Array.isArray(values) || values.length === 0) {
            throw new Error("Gemini returned an empty embedding vector.");
        }

        return values;
    } catch (error) {
        console.error("Gemini embedding failed:", error.message);

        throw new ServiceUnavailableError(
            "Could not understand the search text right now. Please try again.",
        );
    }
};

export const searchCosineScore = (a, b) => cosineSimilarity(a, b);

export const searchQuestionsSemanticService = async (
    queryText,
    k = 5,
    threshold = 0.75,
) => {
    // 1. Generate vector embedding for the input query.
    const queryVector = await searchEmbedText(queryText);

    // 2. Retrieve all active question embeddings.
    const savedVectors = await safeExecute(
        `SELECT question_id, embedding
         FROM question_vectors
         WHERE status = 'ready' OR status IS NULL`,
        [],
    );

    // 3. Score every saved question.
    const scored = savedVectors.map((row) => ({
        questionId: row.question_id,
        score: cosineSimilarity(queryVector, toVectorArray(row.embedding)),
    }));

    // 4. Filter by threshold and take the top k.
    const best = scored
        .filter((item) => item.score >= threshold)
        .sort((a, b) => b.score - a.score)
        .slice(0, k);

    if (best.length === 0) {
        return [];
    }

    // 5. Fetch full question details, including author avatar.
    await Promise.all([
        ensureQuestionViewsTable(),
        ensureQuestionLikesTable(),
    ]);
    const questionIds = best.map((item) => item.questionId);
    const marks = questionIds.map(() => "?").join(", ");

    const details = await safeExecute(
        `SELECT
            q.question_id,
            q.question_hash,
            q.title,
            q.content,
            q.created_at,
            q.updated_at,
            u.user_id,
            u.first_name,
            u.last_name,
            u.avatar,
            (SELECT COUNT(*) FROM answers a
             WHERE a.question_id = q.question_id) AS answer_count,
            (SELECT COUNT(*) FROM question_views qv
             WHERE qv.question_id = q.question_id) AS view_count,
            (SELECT COUNT(*) FROM question_likes ql
             WHERE ql.question_id = q.question_id) AS likes_count
         FROM questions q
         JOIN users u ON u.user_id = q.user_id
         WHERE q.question_id IN (${marks})`,
        questionIds,
    );

    const lookup = Object.fromEntries(
        details.map((row) => [row.question_id, row]),
    );

    // 6. Format and assemble results.
    return best
        .map((item) => {
            const question = lookup[item.questionId];

            if (!question) return null;

            return {
                id: question.question_id,
                questionHash: question.question_hash,
                title: question.title,
                content: question.content,
                answerCount: Number(question.answer_count || 0),
                viewCount: Number(question.view_count || 0),
                likesCount: Number(question.likes_count || 0),
                createdAt: question.created_at,
                updatedAt: question.updated_at,
                author: {
                    id: question.user_id,
                    firstName: question.first_name,
                    lastName: question.last_name,
                    avatar: question.avatar,
                },
                score: Number(item.score.toFixed(6)),
            };
        })
        .filter(Boolean);
};

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Delete Question Service (Author Only)
 * Description: Permanently deletes a question owned by the authenticated user.
 *
 * Workflow Steps:
 * 1. Fetch question_id and author user_id from MySQL by question_hash.
 * 2. Throw 404 NotFoundError if question does not exist.
 * 3. Enforce strict ownership guard: throw 403 ForbiddenError if non-author.
 * 4. Delete question (MySQL ON DELETE CASCADE cleans child answers & vectors).
 * ============================================================================
 */
export const deleteQuestionService = async ({ questionHash, userId }) => {
    // Step 1: Look up question ID and original author ID
    const rows = await safeExecute(
        `SELECT question_id, user_id
         FROM questions
         WHERE question_hash = ?
         LIMIT 1`,
        [questionHash],
    );

    // Step 2: Handle non-existent question
    if (!rows || rows.length === 0) {
        throw new NotFoundError("Question not found.");
    }

    const question = rows[0];

    // Step 3: Enforce author-only ownership guard (blocks non-authors with HTTP 403)
    if (Number(question.user_id) !== Number(userId)) {
        throw new ForbiddenError(
            "You do not have permission to delete this question.",
        );
    }

    // Step 4: Record any accepted answer authors before cascade-deleting the question
    const acceptedAuthors = await safeExecute(
        `SELECT DISTINCT user_id
         FROM answers
         WHERE question_id = ? AND COALESCE(is_accepted, 0) = 1`,
        [question.question_id],
    );

    // Step 5: Execute DELETE (compound WHERE adds defense-in-depth; DB cascades children)
    await safeExecute(
        `DELETE FROM questions
         WHERE question_id = ? AND user_id = ?`,
        [question.question_id, userId],
    );

    if (acceptedAuthors.length > 0) {
        await syncUsersReputation(acceptedAuthors.map((row) => row.user_id));
    }

    return {
        deleted: true,
        questionHash,
    };
};

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Update Question Service (Author Only)
 * Description: Updates title and content of an existing question if authored by caller.
 *
 * Workflow Steps:
 * 1. Look up question by question_hash; throw 404 if missing.
 * 2. Compare question.user_id against authenticated userId; throw 403 if mismatch.
 * 3. Update title and content in MySQL and return updated payload.
 * ============================================================================
 */
export const updateQuestionService = async ({
    questionHash,
    userId,
    title,
    content,
}) => {
    // Step 1: Fetch question existence and author ID
    const rows = await safeExecute(
        `SELECT question_id, user_id
         FROM questions
         WHERE question_hash = ?
         LIMIT 1`,
        [questionHash],
    );

    if (!rows || rows.length === 0) {
        throw new NotFoundError("Question not found.");
    }

    const question = rows[0];

    // Step 2: Strictly enforce original author ownership (403 Forbidden if different user)
    if (Number(question.user_id) !== Number(userId)) {
        throw new ForbiddenError("You cannot modify another user's content");
    }

    // Step 3: Persist updated title and content
    await safeExecute(
        `UPDATE questions
         SET title = ?, content = ?
         WHERE question_id = ? AND user_id = ?`,
        [title, content, question.question_id, userId],
    );

    return {
        questionHash,
        title,
        content,
        updatedAt: new Date().toISOString(),
    };
};

// Cache flag so question_likes table creation runs at most once per process
let _questionLikesTableReady = false;

/**
 * Ensures the question_likes table exists with a compound PRIMARY KEY (user_id, question_id)
 * to structurally prevent duplicate likes from the same user.
 */
const ensureQuestionLikesTable = async () => {
    if (_questionLikesTableReady) return;
    await safeExecute(
      `CREATE TABLE IF NOT EXISTS question_likes (
            user_id BIGINT NOT NULL,
            question_id BIGINT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, question_id)
        )`,
      [],
    );
    _questionLikesTableReady = true;
};

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Toggle Question Like Service
 * Description: Atomically likes or unlikes a question for any authenticated user.
 *
 * Workflow Steps:
 * 1. Resolve questionHash to numeric question_id (404 if not found).
 * 2. Check question_likes for existing (user_id, question_id) row.
 * 3. If found -> DELETE (unlike); if not found -> INSERT (like).
 * 4. Query total likes count and return { liked, userLiked, likesCount }.
 * ============================================================================
 */
export const toggleQuestionLikeService = async ({ questionHash, userId }) => {
    await ensureQuestionLikesTable();

    // Step 1: Resolve 16-char hash to numeric question_id
    const qRows = await safeExecute(
        `SELECT question_id
         FROM questions
         WHERE question_hash = ?
         LIMIT 1`,
        [questionHash],
    );

    if (!qRows || qRows.length === 0) {
        throw new NotFoundError("Question not found.");
    }

    const questionId = qRows[0].question_id;

    // Step 2: Check whether user already liked this question
    const existing = await safeExecute(
        `SELECT 1
         FROM question_likes
         WHERE user_id = ? AND question_id = ?
         LIMIT 1`,
        [userId, questionId],
    );

    let liked = false;

    // Step 3: Atomic toggle - remove like if present, otherwise insert new like
    if (existing && existing.length > 0) {
        await safeExecute(
            `DELETE FROM question_likes
             WHERE user_id = ? AND question_id = ?`,
            [userId, questionId],
        );
    } else {
        await safeExecute(
            `INSERT INTO question_likes (user_id, question_id)
             VALUES (?, ?)`,
            [userId, questionId],
        );
        liked = true;
    }

    // Step 4: Count updated total likes and return both liked and userLiked for UI persistence
    const countRows = await safeExecute(
        `SELECT COUNT(*) AS total
         FROM question_likes
         WHERE question_id = ?`,
        [questionId],
    );

    return {
        liked,
        userLiked: liked,
        likesCount: Number(countRows[0]?.total || 0),
    };
};

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Get Question Like Status Service
 * Description: Fetches total likes and whether the current user liked the question,
 * allowing the active red heart state to persist across page navigation.
 * ============================================================================
 */
export const getQuestionLikeStatusService = async ({
    questionHash,
    userId,
}) => {
    await ensureQuestionLikesTable();

    // Step 1: Resolve question_id from hash
    const qRows = await safeExecute(
        `SELECT question_id
         FROM questions
         WHERE question_hash = ?
         LIMIT 1`,
        [questionHash],
    );

    if (!qRows || qRows.length === 0) {
        throw new NotFoundError("Question not found.");
    }

    const questionId = qRows[0].question_id;

    // Step 2: Fetch aggregate like count
    const countRows = await safeExecute(
        `SELECT COUNT(*) AS total
         FROM question_likes
         WHERE question_id = ?`,
        [questionId],
    );

    let liked = false;

    // Step 3: Check if authenticated user has an existing like row
    if (userId) {
        const existing = await safeExecute(
            `SELECT 1
             FROM question_likes
             WHERE user_id = ? AND question_id = ?
             LIMIT 1`,
            [userId, questionId],
        );

        liked = Boolean(existing && existing.length > 0);
    }

    // Return both liked and userLiked alongside likesCount for consistent client checks
    return {
        liked,
        userLiked: liked,
        likesCount: Number(countRows[0]?.total || 0),
    };
};

// Toggle bookmark status for a question on behalf of the current user
export const toggleQuestionBookmarkService = async ({ questionHash, userId }) => {
    await ensureQuestionBookmarksTable();

    // Find target question ID from questionHash
    const questionRows = await safeExecute(
        `SELECT question_id FROM questions WHERE question_hash = ? LIMIT 1`,
        [questionHash],
    );

    if (!questionRows || questionRows.length === 0) {
        throw new NotFoundError("Question not found.");
    }

    const questionId = questionRows[0].question_id;

    // Check if bookmark already exists for this user and question
    const existing = await safeExecute(
        `SELECT 1 FROM question_bookmarks WHERE user_id = ? AND question_id = ? LIMIT 1`,
        [userId, questionId],
    );

    let bookmarked = false;

    if (existing && existing.length > 0) {
        await safeExecute(
            `DELETE FROM question_bookmarks WHERE user_id = ? AND question_id = ?`,
            [userId, questionId],
        );
    } else {
        await safeExecute(
            `INSERT INTO question_bookmarks (user_id, question_id) VALUES (?, ?)`,
            [userId, questionId],
        );
        bookmarked = true;
    }

    return {
        bookmarked,
        isBookmarked: bookmarked,
    };
};

// Fetch all questions saved/bookmarked by the authenticated user
export const getSavedQuestionsService = async ({ userId }) => {
    await Promise.all([
        ensureQuestionBookmarksTable(),
        ensureQuestionViewsTable(),
        ensureQuestionLikesTable(),
    ]);

    const savedRows = await safeExecute(
        `SELECT
            q.question_id AS id,
            q.question_hash,
            q.title,
            q.content,
            LEFT(q.content, ${CONTENT_PREVIEW_LENGTH}) AS content_preview,
            q.created_at,
            q.updated_at,
            qb.created_at AS saved_at,
            u.user_id,
            u.first_name,
            u.last_name,
            u.username,
            u.avatar,
            COALESCE(u.reputation, 0) AS reputation,
            (SELECT COUNT(*) FROM answers a WHERE a.question_id = q.question_id) AS answer_count,
            (SELECT COUNT(*) FROM question_views qv WHERE qv.question_id = q.question_id) AS view_count,
            (SELECT COUNT(*) > 0 FROM answers a WHERE a.question_id = q.question_id AND a.is_accepted = 1) AS has_accepted_answer,
            (SELECT COUNT(*) FROM question_likes ql WHERE ql.question_id = q.question_id) AS likes_count
         FROM question_bookmarks qb
         INNER JOIN questions q ON q.question_id = qb.question_id
         INNER JOIN users u ON u.user_id = q.user_id
         WHERE qb.user_id = ?
         ORDER BY qb.created_at DESC`,
        [userId],
    );

    // Format rows consistently with standard question cards
    const questions = savedRows.map((row) => ({
        ...mapQuestionRow(row),
        hasAcceptedAnswer: Boolean(row.has_accepted_answer),
        isBookmarked: true,
        savedAt: row.saved_at,
    }));

    return {
        questions,
        data: questions,
    };
};
