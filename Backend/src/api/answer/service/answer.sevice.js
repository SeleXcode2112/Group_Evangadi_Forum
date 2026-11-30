/**
 * Service for creating and retrieving forum answers.
 *
 * Enforces business rules:
 * - Checks that the target question exists in the database.
 * - Prevents users from answering their own questions to encourage peer collaboration.
 *
 * After insertion, retrieves the created answer joined with author profile fields
 * to return the complete object to the caller.
 *
 * Future improvement: Add support for marking answers as accepted solutions and answer upvoting.
 */

import { safeExecute } from "../../../../db/config.js"; // Adjust configuration paths
import {
    BadRequestError,
    NotFoundError,
    ForbiddenError,
} from "../../../utils/errors/index.js";

const getQuestionOwner = async (questionId) => {
    const rows = await safeExecute(
        "SELECT question_id, user_id FROM questions WHERE question_id = ? LIMIT 1",
        [questionId],
    );

    if (rows.length === 0) {
        throw new NotFoundError("Question not found");
    }

    return rows[0];
};

export const createAnswerService = async ({ questionId, userId, content }) => {
    const question = await getQuestionOwner(questionId);
    if (question.user_id === userId) {
        throw new BadRequestError("You cannot answer your own question");
    }

    const insertSql =
        "INSERT INTO answers (question_id, user_id, content) VALUES (?, ?, ?);";
    const result = await safeExecute(insertSql, [questionId, userId, content]);

    return {
        id: result.insertId,
        questionId,
        content,
        author: {
            id: userId,
        },
    };
};

export const getSingleQuestionService = async (paramInput) => {
    const questionHash =
        typeof paramInput === "string" ? paramInput : paramInput?.questionHash;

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

    const answersSql = `
        SELECT
            a.answer_id AS id,
            a.content,
            a.created_at AS createdAt,
            a.updated_at AS updatedAt,
            au.user_id AS userId,
            au.first_name AS firstName,
            au.last_name AS lastName,
            au.avatar AS avatar
        FROM answers a
        JOIN users au ON au.user_id = a.user_id
        WHERE a.question_id = ?
        ORDER BY a.created_at DESC
        LIMIT ${normalizedAnswerLimit}
    `;

    const answers = await safeExecute(answersSql, [questionId]);

    return {
        question: {
            id: question.id,
            questionHash: question.questionHash,
            title: question.title,
            content: question.content,
            answerCount: Number(question.answerCount || 0),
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
            createdAt: answer.createdAt,
            updatedAt: answer.updatedAt,
            author: {
                id: answer.userId,
                firstName: answer.firstName,
                lastName: answer.lastName,
                avatar: answer.avatar,
            },
        })),
        answersMeta: {
            limit: normalizedAnswerLimit,
            total: answers.length,
        },
    };
};

/**
 * Deletes an answer only if the authenticated user wrote it.
 *
 * @param {Object} params
 * @param {number} params.answerId - Primary key of the answer
 * @param {number} params.userId - Authenticated user's ID
 * @returns {Promise<{ deleted: boolean, answerId: number }>}
 */
export const deleteAnswerService = async ({ answerId, userId }) => {
    // Step 1: Query answer existence and author ID
    const rows = await safeExecute(
        `SELECT answer_id, user_id, question_id FROM answers WHERE answer_id = ? LIMIT 1`,
        [Number(answerId)],
    );

    // Step 2: Handle non-existent answer
    if (!rows || rows.length === 0) {
        throw new NotFoundError("Answer not found.");
    }

    const answer = rows[0];

    // Step 3: Enforce strict author permission
    if (Number(answer.user_id) !== Number(userId)) {
        throw new ForbiddenError(
            "You do not have permission to delete this answer.",
        );
    }

    // Step 4: Delete the answer record
    await safeExecute(
        `DELETE FROM answers WHERE answer_id = ? AND user_id = ?`,
        [Number(answerId), userId],
    );

    return {
        deleted: true,
        answerId: Number(answerId),
    };
};

/**
 * ============================================================================
 * TASK: Update Answer Service (Author Only)
 * ============================================================================
 */
export const updateAnswerService = async ({ answerId, userId, content }) => {
    const rows = await safeExecute(
        `SELECT answer_id, user_id FROM answers WHERE answer_id = ? LIMIT 1`,
        [Number(answerId)],
    );

    if (!rows || rows.length === 0) {
        throw new NotFoundError("Answer not found.");
    }

    const answer = rows[0];

    // Enforce strict author permission
    if (Number(answer.user_id) !== Number(userId)) {
        throw new ForbiddenError("You cannot modify another user's content");
    }

    await safeExecute(
        `UPDATE answers SET content = ? WHERE answer_id = ? AND user_id = ?`,
        [content, Number(answerId), userId],
    );

    return {
        answerId: Number(answerId),
        content,
        updatedAt: new Date().toISOString(),
    };
};

/**
 * Helper to ensure answer_reactions table exists
 */
export const ensureAnswerReactionsTable = async () => {
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS answer_reactions (
      user_id INT NOT NULL,
      answer_id INT NOT NULL,
      reaction ENUM('like', 'dislike') NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, answer_id),
      INDEX idx_answer_reactions_answer_id (answer_id)
    )`,
        [],
    );
};

/**
 * Helper to fetch like/dislike counts and current user's reaction for an answer.
 */
const getAnswerReactionSummary = async (answerId, userId) => {
  const countRows = await safeExecute(
    `SELECT
       COALESCE(SUM(CASE WHEN reaction = 'like' THEN 1 ELSE 0 END), 0) AS likesCount,
       COALESCE(SUM(CASE WHEN reaction = 'dislike' THEN 1 ELSE 0 END), 0) AS dislikesCount
     FROM answer_reactions
     WHERE answer_id = ?`,
    [Number(answerId)]
  );

  let userReaction = null;
  if (userId) {
    const existing = await safeExecute(
      `SELECT reaction FROM answer_reactions WHERE user_id = ? AND answer_id = ? LIMIT 1`,
      [userId, Number(answerId)]
    );
    userReaction = existing?.[0]?.reaction ?? null;
  }

  return {
    liked: userReaction === "like",
    disliked: userReaction === "dislike",
    likesCount: Number(countRows[0]?.likesCount || 0),
    dislikesCount: Number(countRows[0]?.dislikesCount || 0),
  };
};

/**
 * Shared helper to toggle 'like' or 'dislike' on an answer.
 */
const toggleAnswerReactionService = async ({ answerId, userId, targetReaction }) => {
  await ensureAnswerReactionsTable();

  const aRows = await safeExecute(
    `SELECT answer_id FROM answers WHERE answer_id = ? LIMIT 1`,
    [Number(answerId)]
  );

  if (!aRows || aRows.length === 0) {
    throw new NotFoundError("Answer not found.");
  }

  const existing = await safeExecute(
    `SELECT reaction FROM answer_reactions WHERE user_id = ? AND answer_id = ? LIMIT 1`,
    [userId, Number(answerId)]
  );

  const currentReaction = existing?.[0]?.reaction ?? null;

  if (currentReaction === targetReaction) {
    await safeExecute(
      `DELETE FROM answer_reactions WHERE user_id = ? AND answer_id = ?`,
      [userId, Number(answerId)]
    );
  } else if (currentReaction) {
    await safeExecute(
      `UPDATE answer_reactions SET reaction = ? WHERE user_id = ? AND answer_id = ?`,
      [targetReaction, userId, Number(answerId)]
    );
  } else {
    await safeExecute(
      `INSERT INTO answer_reactions (user_id, answer_id, reaction) VALUES (?, ?, ?)`,
      [userId, Number(answerId), targetReaction]
    );
  }

  return getAnswerReactionSummary(answerId, userId);
};

/**
 * ============================================================================
 * TASK: Toggle Answer Like Service (Anyone can like)
 * ============================================================================
 */
export const toggleAnswerLikeService = async ({ answerId, userId }) => {
  return toggleAnswerReactionService({
    answerId,
    userId,
    targetReaction: "like",
  });
};

/**
 * ============================================================================
 * TASK: Toggle Answer Dislike Service (Anyone can dislike)
 * ============================================================================
 */
export const toggleAnswerDislikeService = async ({ answerId, userId }) => {
  return toggleAnswerReactionService({
    answerId,
    userId,
    targetReaction: "dislike",
  });
};

/**
 * ============================================================================
 * TASK: Get Answer Like/Dislike Status Service
 * ============================================================================
 */
export const getAnswerLikeStatusService = async ({ answerId, userId }) => {
  await ensureAnswerReactionsTable();
  const summary = await getAnswerReactionSummary(answerId, userId);
  return {
    ...summary,
    userLiked: summary.liked,
    userDisliked: summary.disliked,
  };
};
