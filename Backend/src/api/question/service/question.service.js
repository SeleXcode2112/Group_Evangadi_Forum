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
    const { userId, title, content, tags } = payload;
    const formattedTags = Array.isArray(tags)
        ? tags.join(", ")
        : typeof tags === "string"
        ? tags.trim()
        : "";

    const insertQuestionSql = `
        INSERT INTO questions (question_hash, user_id, title, content, tags)
        VALUES (?, ?, ?, ?, ?);
    `;

    const questionHash = generateQuestionHash();

    let questionResult;

    try {
        questionResult = await safeExecute(insertQuestionSql, [
            questionHash,
            userId,
            title,
            content,
            formattedTags,
        ]);
    } catch (error) {
        if (error?.code === "ER_NO_REFERENCED_ENTRY") {
            throw new BadRequestError("User does not exist.");
        }

        throw error;
    }

    const questionId = questionResult.insertId;

    const creationResult = {
        id: questionId,
        questionHash,
        title,
        content,
        tags: formattedTags,
        views: 0,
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

export const parseListQuestionsQuery = (rawQuery = {}) => {
    const keywordParam = rawQuery.search ?? rawQuery.q;
    const keyword = typeof keywordParam === "string" ? keywordParam.trim() : "";
    const mine = rawQuery.mine === "true" || rawQuery.mine === true;
    const sortBy =
        typeof rawQuery.sortBy === "string"
            ? rawQuery.sortBy.trim().toLowerCase()
            : typeof rawQuery.tab === "string"
            ? rawQuery.tab.trim().toLowerCase()
            : "newest";
    const noAnswers = rawQuery.noAnswers === "true" || rawQuery.noAnswers === true;
    const noAcceptedAnswers =
        rawQuery.noAcceptedAnswers === "true" || rawQuery.noAcceptedAnswers === true;
    const hasBounty = rawQuery.hasBounty === "true" || rawQuery.hasBounty === true;
    const daysOld = Number.parseInt(rawQuery.daysOld, 10);
    const tag = typeof rawQuery.tag === "string" ? rawQuery.tag.trim() : "";

    const page = Number.parseInt(rawQuery.page, 10);
    const limit = Number.parseInt(rawQuery.limit, 10);

    return {
        keyword,
        mine,
        sortBy,
        noAnswers,
        noAcceptedAnswers,
        hasBounty,
        daysOld: Number.isInteger(daysOld) && daysOld > 0 ? daysOld : null,
        tag,
        page: Number.isInteger(page) && page > 0 ? page : 1,
        limit:
            Number.isInteger(limit) && limit > 0
                ? Math.min(limit, LIST_QUESTIONS_MAX_LIMIT)
                : LIST_QUESTIONS_DEFAULT_LIMIT,
    };
};

export const escapeLike = (value) =>
    value.replace(/[\\%_]/g, (char) => `\\${char}`);

export const buildListQuestionsQuery = ({
    keyword = "",
    mine = false,
    userId,
    sortBy = "newest",
    noAnswers = false,
    noAcceptedAnswers = false,
    hasBounty = false,
    daysOld = null,
    tag = "",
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
        conditions.push("(q.title LIKE ? OR q.content LIKE ? OR q.tags LIKE ?)");
        params.push(pattern, pattern, pattern);
    }

    if (tag) {
        const tagPattern = `%${escapeLike(tag)}%`;
        conditions.push("(q.tags LIKE ? OR q.title LIKE ? OR q.content LIKE ?)");
        params.push(tagPattern, tagPattern, tagPattern);
    }

    if (noAnswers || sortBy === "unanswered") {
        conditions.push(
            "(SELECT COUNT(*) FROM answers a WHERE a.question_id = q.question_id) = 0",
        );
    }

    if (noAcceptedAnswers) {
        conditions.push(
            "NOT EXISTS (SELECT 1 FROM answers a WHERE a.question_id = q.question_id AND a.is_accepted = 1)",
        );
    }

    if (hasBounty || sortBy === "bountied" || sortBy === "bounty_ending") {
        conditions.push("COALESCE(q.bounty, 0) > 0");
    }

    if (daysOld && Number.isInteger(daysOld) && daysOld > 0) {
        conditions.push("q.created_at >= NOW() - INTERVAL ? DAY");
        params.push(daysOld);
    }

    if (sortBy === "week") {
        conditions.push("q.created_at >= NOW() - INTERVAL 7 DAY");
    } else if (sortBy === "month") {
        conditions.push("q.created_at >= NOW() - INTERVAL 30 DAY");
    }

    const whereClause = conditions.length
        ? `WHERE ${conditions.join(" AND ")}`
        : "";

    const offset = (page - 1) * limit;

    // Sorting strategies matching StackOverflow tabs and filter panel
    let orderClause = "ORDER BY q.created_at DESC, q.question_id DESC";
    if (
        sortBy === "active" ||
        sortBy === "recent activity" ||
        sortBy === "recent_activity"
    ) {
        orderClause =
            "ORDER BY COALESCE((SELECT MAX(a.created_at) FROM answers a WHERE a.question_id = q.question_id), q.updated_at, q.created_at) DESC, q.question_id DESC";
    } else if (
        sortBy === "score" ||
        sortBy === "highest score" ||
        sortBy === "highest_score"
    ) {
        orderClause =
            "ORDER BY (SELECT COUNT(*) FROM question_likes ql WHERE ql.question_id = q.question_id) DESC, q.created_at DESC";
    } else if (
        sortBy === "frequent" ||
        sortBy === "most frequent" ||
        sortBy === "most_frequent" ||
        sortBy === "most activity" ||
        sortBy === "most_activity"
    ) {
        orderClause =
            "ORDER BY (SELECT COUNT(*) FROM answers a WHERE a.question_id = q.question_id) DESC, q.views DESC, q.created_at DESC";
    } else if (sortBy === "trending") {
        orderClause =
            "ORDER BY ((SELECT COUNT(*) FROM answers a WHERE a.question_id = q.question_id) * 2 + (SELECT COUNT(*) FROM question_likes ql WHERE ql.question_id = q.question_id) * 3 + COALESCE(q.views, 0)) DESC, q.created_at DESC";
    } else if (sortBy === "week" || sortBy === "month") {
        orderClause =
            "ORDER BY (SELECT COUNT(*) FROM question_likes ql WHERE ql.question_id = q.question_id) DESC, (SELECT COUNT(*) FROM answers a WHERE a.question_id = q.question_id) DESC, q.created_at DESC";
    }

    const listSql = `
        SELECT
            q.question_id AS id,
            q.question_hash,
            q.title,
            q.content,
            q.tags,
            COALESCE(q.views, 0) AS views,
            LEFT(q.content, ${CONTENT_PREVIEW_LENGTH}) AS content_preview,
            q.created_at,
            q.updated_at,
            u.user_id,
            u.first_name,
            u.last_name,
            u.username,
            u.avatar,
            COALESCE(u.reputation, 0) AS reputation,
            (SELECT COUNT(*) FROM answers a
             WHERE a.question_id = q.question_id) AS answer_count,
            (SELECT COUNT(*) > 0 FROM answers a
             WHERE a.question_id = q.question_id AND a.is_accepted = 1) AS has_accepted_answer,
            (SELECT COUNT(*) FROM question_likes ql
             WHERE ql.question_id = q.question_id) AS likes_count
        FROM questions q
        INNER JOIN users u ON u.user_id = q.user_id
        ${whereClause}
        ${orderClause}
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
    // Parse tags: split comma separated or auto-generate tags if empty
    let tagsList = [];
    if (typeof row.tags === "string" && row.tags.trim()) {
        tagsList = row.tags
            .split(",")
            .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9\-_]/g, ""))
            .filter(Boolean);
    }
    if (tagsList.length === 0) {
        // Fallback auto-tags from title and content
        const textToScan = `${row.title || ""} ${row.content || ""}`.toLowerCase();
        const commonTechTags = [
            "javascript", "react", "node", "express", "sql", "mysql", "css",
            "html", "python", "jwt", "api", "cors", "vite", "frontend", "backend"
        ];
        tagsList = commonTechTags.filter((tag) => textToScan.includes(tag)).slice(0, 4);
        if (tagsList.length === 0) {
            tagsList = ["discussion"];
        }
    }

    const result = {
        questionHash: row.question_hash,
        title: row.title,
        answerCount: Number(row.answer_count || 0),
        votes: Number(row.likes_count || 0),
        likesCount: Number(row.likes_count || 0),
        views: Number(row.views || 0),
        tags: tagsList,
        hasAcceptedAnswer: Boolean(row.has_accepted_answer),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        author: {
            id: row.user_id,
            firstName: row.first_name,
            lastName: row.last_name,
            fullName:
                [row.first_name, row.last_name].filter(Boolean).join(" ").trim() ||
                row.username ||
                "Anonymous",
            username: row.username || null,
            avatar: row.avatar,
            reputation: Number(row.reputation || 1),
        },
    };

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
    sortBy = "newest",
    noAnswers = false,
    noAcceptedAnswers = false,
    hasBounty = false,
    daysOld = null,
    tag = "",
    page = 1,
    limit = LIST_QUESTIONS_DEFAULT_LIMIT,
}) => {
    const { listSql, countSql, params } = buildListQuestionsQuery({
        keyword,
        mine,
        userId,
        sortBy,
        noAnswers,
        noAcceptedAnswers,
        hasBounty,
        daysOld,
        tag,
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
            sortBy,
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

// Ensure question_bookmarks table exists before querying
const ensureQuestionBookmarksTable = async () => {
  if (_questionBookmarksTableReady) return;
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS question_bookmarks (
      user_id INT NOT NULL,
      question_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, question_id),
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(question_id) ON DELETE CASCADE,
      INDEX idx_question_bookmarks_user_id (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    []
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
            q.tags AS tags,
            COALESCE(q.views, 0) AS views,
            q.created_at AS createdAt,
            q.updated_at AS updatedAt,
            u.user_id AS userId,
            u.first_name AS firstName,
            u.last_name AS lastName,
            u.username AS username,
            u.avatar AS avatar,
            COALESCE(u.reputation, 0) AS reputation,
            COUNT(DISTINCT a.answer_id) AS answerCount
        FROM questions q
        JOIN users u ON u.user_id = q.user_id
        LEFT JOIN answers a ON a.question_id = q.question_id
        WHERE q.question_hash = ?
        GROUP BY q.question_id, u.user_id
    `;

    // Increment question views counter asynchronously
    safeExecute("UPDATE questions SET views = COALESCE(views, 0) + 1 WHERE question_hash = ?", [questionHash]).catch(() => {});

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

  // 4. Check whether the current user bookmarked this question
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
    try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

        const response = await ai.models.embedContent({
            model: process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001",
            contents: text,
            config: { taskType: "RETRIEVAL_QUERY" },
        });

        return response.embeddings[0].values;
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
         WHERE status = 'ready'`,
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
             WHERE a.question_id = q.question_id) AS answer_count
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
 * TASK: Delete Question Service (Author Only)
 * ============================================================================
 */
export const deleteQuestionService = async ({ questionHash, userId }) => {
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

    if (Number(question.user_id) !== Number(userId)) {
        throw new ForbiddenError(
            "You do not have permission to delete this question.",
        );
    }

    await safeExecute(
        `DELETE FROM questions
         WHERE question_id = ? AND user_id = ?`,
        [question.question_id, userId],
    );

    return {
        deleted: true,
        questionHash,
    };
};

/**
 * ============================================================================
 * TASK: Update Question Service (Author Only)
 * ============================================================================
 */
export const updateQuestionService = async ({
    questionHash,
    userId,
    title,
    content,
}) => {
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

    if (Number(question.user_id) !== Number(userId)) {
        throw new ForbiddenError("You cannot modify another user's content");
    }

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

/**
 * Helper to ensure question_likes table exists.
 */
const ensureQuestionLikesTable = async () => {
    await safeExecute(
        `CREATE TABLE IF NOT EXISTS question_likes (
            user_id INT NOT NULL,
            question_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, question_id)
        )`,
        [],
    );
};

/**
 * ============================================================================
 * TASK: Toggle Question Like Service (Anyone can like)
 * ============================================================================
 */
export const toggleQuestionLikeService = async ({ questionHash, userId }) => {
    await ensureQuestionLikesTable();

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

    const existing = await safeExecute(
        `SELECT 1
         FROM question_likes
         WHERE user_id = ? AND question_id = ?
         LIMIT 1`,
        [userId, questionId],
    );

    let liked = false;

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
 * TASK: Get Question Like Status Service
 * ============================================================================
 */
export const getQuestionLikeStatusService = async ({
    questionHash,
    userId,
}) => {
    await ensureQuestionLikesTable();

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

    const countRows = await safeExecute(
        `SELECT COUNT(*) AS total
         FROM question_likes
         WHERE question_id = ?`,
        [questionId],
    );

    let liked = false;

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
    await ensureQuestionBookmarksTable();

    const savedRows = await safeExecute(
        `SELECT
            q.question_id AS id,
            q.question_hash,
            q.title,
            q.content,
            q.tags,
            COALESCE(q.views, 0) AS views,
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
        isBookmarked: true,
        savedAt: row.saved_at,
    }));

    return {
        questions,
        data: questions,
    };
};
