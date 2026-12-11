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

export const ACCEPTED_ANSWER_REPUTATION = 15;

/**
 * Recomputes authoritative reputation from accepted answers (+15 each) for the
 * given user IDs and returns a map of { [userId]: updatedReputation }.
 */
export const syncUsersReputation = async (userIds, conn = null) => {
    const uniqueIds = [
        ...new Set(
            (userIds || [])
                .map((id) => Number(id))
                .filter((id) => Number.isInteger(id) && id > 0),
        ),
    ];

    if (uniqueIds.length === 0) {
        return {};
    }

    const runQuery = async (sql, params) => {
        if (conn) {
            const [rows] = await conn.execute(sql, params);
            return rows;
        }
        return safeExecute(sql, params);
    };

    const placeholders = uniqueIds.map(() => "?").join(", ");

    await runQuery(
        `UPDATE users u
         SET u.reputation = COALESCE((
           SELECT COUNT(*) * ${ACCEPTED_ANSWER_REPUTATION}
           FROM answers a
           WHERE a.user_id = u.user_id AND COALESCE(a.is_accepted, 0) = 1
         ), 0)
         WHERE u.user_id IN (${placeholders})`,
        uniqueIds,
    );

    const rows = await runQuery(
        `SELECT user_id, COALESCE(reputation, 0) AS reputation
         FROM users
         WHERE user_id IN (${placeholders})`,
        uniqueIds,
    );

    const reputations = {};
    for (const row of rows) {
        reputations[Number(row.user_id)] = Number(row.reputation || 0);
    }
    return reputations;
};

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

// export const createAnswerService = async ({ questionId, userId, content }) => {
//     const question = await getQuestionOwner(questionId);
//     if (question.user_id === userId) {
//         throw new BadRequestError("You cannot answer your own question");
//     }

//     const insertSql =
//         "INSERT INTO answers (question_id, user_id, content) VALUES (?, ?, ?);";
//     const result = await safeExecute(insertSql, [questionId, userId, content]);

//     return {
//         id: result.insertId,
//         questionId,
//         content,
//         author: {
//             id: userId,
//         },
//     };
// };



export const createAnswerService = async ({ questionId, userId, content }) => {
  const question = await getQuestionOwner(questionId);

  if (Number(question.user_id) === Number(userId)) {
    throw new BadRequestError("You cannot answer your own question");
  }

  await safeExecute(
    `
        CREATE TABLE IF NOT EXISTS answer_id_sequence (
            id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY
        )
    `,
    [],
  );

  await safeExecute(
    `INSERT IGNORE INTO answer_id_sequence (id)
         SELECT MAX(answer_id) FROM answers`,
    [],
  );

  const idResult = await safeExecute(
    `INSERT INTO answer_id_sequence () VALUES ()`,
    [],
  );

  const answerId = Number(idResult.insertId);

  const insertSql = `
        INSERT INTO answers (answer_id, question_id, user_id, content)
        VALUES (?, ?, ?, ?)
    `;

  await safeExecute(insertSql, [answerId, questionId, userId, content]);

  return {
    id: answerId,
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
    // Step 1: Query answer existence, author ID, and acceptance status
    const rows = await safeExecute(
        `SELECT answer_id, user_id, question_id, COALESCE(is_accepted, 0) AS is_accepted
         FROM answers WHERE answer_id = ? LIMIT 1`,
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

    // Step 5: Recompute solver reputation if an accepted answer was removed
    if (Boolean(answer.is_accepted)) {
        await syncUsersReputation([Number(answer.user_id)]);
    }

    return {
        deleted: true,
        answerId: Number(answerId),
    };
};

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Update Answer Service (Author Only)
 * Description: Updates an answer's content after verifying original authorship.
 *
 * Workflow Steps:
 * 1. Fetch answer_id and user_id from answers table (404 if missing).
 * 2. Compare answer.user_id with authenticated userId (403 Forbidden if mismatch).
 * 3. Persist updated content in MySQL and return updatedAt timestamp.
 * ============================================================================
 */
export const updateAnswerService = async ({ answerId, userId, content }) => {
    // Step 1: Verify answer exists and retrieve author ID
    const rows = await safeExecute(
        `SELECT answer_id, user_id FROM answers WHERE answer_id = ? LIMIT 1`,
        [Number(answerId)],
    );

    if (!rows || rows.length === 0) {
        throw new NotFoundError("Answer not found.");
    }

    const answer = rows[0];

    // Step 2: Enforce strict author permission (non-authors get HTTP 403 Forbidden)
    if (Number(answer.user_id) !== Number(userId)) {
        throw new ForbiddenError("You cannot modify another user's content");
    }

    // Step 3: Update content in DB (compound WHERE adds defense-in-depth)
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
 * Ensures answer_reactions table exists with PRIMARY KEY (user_id, answer_id)
 * and ENUM('like', 'dislike') so each user can only hold one reaction per answer.
 */
export const ensureAnswerReactionsTable = async () => {
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS answer_reactions (
      user_id BIGINT NOT NULL,
      answer_id BIGINT NOT NULL,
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
 * Aggregates total likesCount / dislikesCount and checks current user's reaction
 * so the frontend can restore active ThumbsUp / ThumbsDown highlights across reloads.
 */
const getAnswerReactionSummary = async (answerId, userId) => {
  // Sum likes and dislikes separately in one query
  const countRows = await safeExecute(
    `SELECT
       COALESCE(SUM(CASE WHEN reaction = 'like' THEN 1 ELSE 0 END), 0) AS likesCount,
       COALESCE(SUM(CASE WHEN reaction = 'dislike' THEN 1 ELSE 0 END), 0) AS dislikesCount
     FROM answer_reactions
     WHERE answer_id = ?`,
    [Number(answerId)]
  );

  // Check if the authenticated user currently likes or dislikes this answer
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
 * Shared atomic toggle helper for answer 'like' and 'dislike' reactions:
 * - Same reaction clicked again -> DELETE row (removes reaction)
 * - Opposite reaction clicked     -> UPDATE row (switches like <-> dislike)
 * - No existing reaction          -> INSERT row (adds reaction)
 */
const toggleAnswerReactionService = async ({ answerId, userId, targetReaction }) => {
  await ensureAnswerReactionsTable();

  // Verify target answer exists before reacting
  const aRows = await safeExecute(
    `SELECT answer_id FROM answers WHERE answer_id = ? LIMIT 1`,
    [Number(answerId)]
  );

  if (!aRows || aRows.length === 0) {
    throw new NotFoundError("Answer not found.");
  }

  // Check user's current reaction in answer_reactions
  const existing = await safeExecute(
    `SELECT reaction FROM answer_reactions WHERE user_id = ? AND answer_id = ? LIMIT 1`,
    [userId, Number(answerId)]
  );

  const currentReaction = existing?.[0]?.reaction ?? null;

  if (currentReaction === targetReaction) {
    // Clicking active button removes the reaction
    await safeExecute(
      `DELETE FROM answer_reactions WHERE user_id = ? AND answer_id = ?`,
      [userId, Number(answerId)]
    );
  } else if (currentReaction) {
    // Clicking opposite button atomically switches between like and dislike
    await safeExecute(
      `UPDATE answer_reactions SET reaction = ? WHERE user_id = ? AND answer_id = ?`,
      [targetReaction, userId, Number(answerId)]
    );
  } else {
    // First-time reaction: insert new row
    await safeExecute(
      `INSERT INTO answer_reactions (user_id, answer_id, reaction) VALUES (?, ?, ?)`,
      [userId, Number(answerId), targetReaction]
    );
  }

  // Return refreshed summary counts and active booleans
  return getAnswerReactionSummary(answerId, userId);
};

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Toggle Answer Like Service (Anyone Authenticated)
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
 * ADDITIONAL FUNCTIONALITY: Toggle Answer Dislike Service (Anyone Authenticated)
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
 * ADDITIONAL FUNCTIONALITY: Get Answer Like/Dislike Status Service
 * Returns both liked/disliked and userLiked/userDisliked for UI persistence.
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

/**
 * ============================================================================
 * TASK: Toggle Mark as Accepted Solution (Question Author Only)
 * ============================================================================
 * - Verifies the question author is the caller.
 * - Toggles is_accepted on the target answer.
 * - If marking: clears any previously accepted answers for this question,
 *   sets is_accepted = 1, and awards solver +15 reputation.
 * - If unmarking: sets is_accepted = 0 and deducts 15 reputation from solver.
 */
export const toggleAcceptedAnswerService = async ({ answerId, userId }) => {
  // 1. Fetch answer along with the parent question's author
  const answerRows = await safeExecute(
    `SELECT
       a.answer_id,
       a.question_id,
       a.user_id AS solver_id,
       COALESCE(a.is_accepted, 0) AS is_accepted,
       q.user_id AS question_author_id
     FROM answers a
     JOIN questions q ON q.question_id = a.question_id
     WHERE a.answer_id = ?
     LIMIT 1`,
    [Number(answerId)]
  );

  if (!answerRows || answerRows.length === 0) {
    throw new NotFoundError("Answer not found.");
  }

  const answer = answerRows[0];
  const questionAuthorId = Number(answer.question_author_id);
  const solverId = Number(answer.solver_id);
  const questionId = Number(answer.question_id);
  const isCurrentlyAccepted = Boolean(answer.is_accepted);

  // 2. Strict permission: Only the question author can accept/unaccept solutions
  if (questionAuthorId !== Number(userId)) {
    throw new ForbiddenError(
      "Only the author of this question can mark an answer as accepted solution."
    );
  }

  // 3. Toggle logic using authoritative reputation sync
  if (isCurrentlyAccepted) {
    // Unmark answer as accepted
    await safeExecute(
      `UPDATE answers SET is_accepted = FALSE WHERE answer_id = ?`,
      [Number(answerId)]
    );

    const updatedReputations = await syncUsersReputation([solverId]);

    return {
      answerId: Number(answerId),
      questionId,
      isAccepted: false,
      solverId,
      solverReputation: updatedReputations[solverId] ?? 0,
      updatedReputations,
      message: "Solution unaccepted.",
    };
  } else {
    // Capture any previously accepted answer authors on this question before switching
    const prevAccepted = await safeExecute(
      `SELECT answer_id, user_id FROM answers WHERE question_id = ? AND COALESCE(is_accepted, 0) = 1`,
      [questionId]
    );
    const affectedUserIds = [
      solverId,
      ...prevAccepted.map((prev) => Number(prev.user_id)),
    ];

    // Reset all answers for this question to not accepted, then mark target accepted
    await safeExecute(
      `UPDATE answers SET is_accepted = FALSE WHERE question_id = ?`,
      [questionId]
    );

    await safeExecute(
      `UPDATE answers SET is_accepted = TRUE WHERE answer_id = ?`,
      [Number(answerId)]
    );

    const updatedReputations = await syncUsersReputation(affectedUserIds);

    return {
      answerId: Number(answerId),
      questionId,
      isAccepted: true,
      solverId,
      solverReputation: updatedReputations[solverId] ?? 0,
      updatedReputations,
      message: "Marked as accepted solution! Solver awarded +15 reputation.",
    };
  }
};

// Ensure the answer_comments table exists before querying
export const ensureAnswerCommentsTable = async () => {
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS answer_comments (
      comment_id INT AUTO_INCREMENT PRIMARY KEY,
      answer_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (answer_id) REFERENCES answers(answer_id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
      INDEX idx_answer_comments_answer_id (answer_id),
      INDEX idx_answer_comments_user_id (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    [],
  );
};

// Create a follow-up comment under an existing answer (allowed for any user, including question author)
export const createAnswerCommentService = async ({ answerId, userId, content }) => {
  await ensureAnswerCommentsTable();

  // Verify the parent answer exists and fetch question metadata for notifications
  const parentAnswerRows = await safeExecute(
    `SELECT a.answer_id, a.user_id AS answer_author_id, q.question_hash, q.title
     FROM answers a
     JOIN questions q ON q.question_id = a.question_id
     WHERE a.answer_id = ?
     LIMIT 1`,
    [Number(answerId)]
  );

  if (!parentAnswerRows || parentAnswerRows.length === 0) {
    throw new NotFoundError("Answer not found.");
  }

  const parentAnswer = parentAnswerRows[0];

  // Insert the new follow-up comment
  const insertResult = await safeExecute(
    `INSERT INTO answer_comments (answer_id, user_id, content) VALUES (?, ?, ?)`,
    [Number(answerId), Number(userId), content]
  );

  const createdCommentId = insertResult.insertId;

  // Fetch the created comment along with commenter profile details
  const commentRows = await safeExecute(
    `SELECT
       c.comment_id AS id,
       c.answer_id AS answerId,
       c.content,
       c.created_at AS createdAt,
       c.updated_at AS updatedAt,
       u.user_id AS userId,
       u.first_name AS firstName,
       u.last_name AS lastName,
       u.avatar AS avatar
     FROM answer_comments c
     JOIN users u ON u.user_id = c.user_id
     WHERE c.comment_id = ?
     LIMIT 1`,
    [createdCommentId]
  );

  const savedComment = commentRows[0];

  // Notify the answer author if someone else replied to their answer
  if (Number(parentAnswer.answer_author_id) !== Number(userId)) {
    const commenterName = savedComment.firstName || "Someone";
    const noticeMessage = `${commenterName} replied to your answer on: ${parentAnswer.title}`.slice(0, 255);
    safeExecute(
      `INSERT INTO notifications (user_id, message, question_hash) VALUES (?, ?, ?)`,
      [parentAnswer.answer_author_id, noticeMessage, parentAnswer.question_hash]
    ).catch(() => {});
  }

  return {
    id: savedComment.id,
    answerId: savedComment.answerId,
    content: savedComment.content,
    createdAt: savedComment.createdAt,
    updatedAt: savedComment.updatedAt,
    author: {
      id: savedComment.userId,
      firstName: savedComment.firstName,
      lastName: savedComment.lastName,
      avatar: savedComment.avatar,
    },
  };
};

// Update an existing follow-up comment (comment author only)
export const updateAnswerCommentService = async ({ commentId, userId, content }) => {
  await ensureAnswerCommentsTable();

  const existingRows = await safeExecute(
    `SELECT comment_id, user_id FROM answer_comments WHERE comment_id = ? LIMIT 1`,
    [Number(commentId)]
  );

  if (!existingRows || existingRows.length === 0) {
    throw new NotFoundError("Comment not found.");
  }

  // Enforce author-only edit permission
  if (Number(existingRows[0].user_id) !== Number(userId)) {
    throw new ForbiddenError("You can only edit your own comments.");
  }

  await safeExecute(
    `UPDATE answer_comments SET content = ? WHERE comment_id = ? AND user_id = ?`,
    [content, Number(commentId), Number(userId)]
  );

  return {
    id: Number(commentId),
    content,
    updatedAt: new Date().toISOString(),
  };
};

// Delete an existing follow-up comment (comment author only)
export const deleteAnswerCommentService = async ({ commentId, userId }) => {
  await ensureAnswerCommentsTable();

  const existingRows = await safeExecute(
    `SELECT comment_id, user_id FROM answer_comments WHERE comment_id = ? LIMIT 1`,
    [Number(commentId)]
  );

  if (!existingRows || existingRows.length === 0) {
    throw new NotFoundError("Comment not found.");
  }

  // Enforce author-only delete permission
  if (Number(existingRows[0].user_id) !== Number(userId)) {
    throw new ForbiddenError("You can only delete your own comments.");
  }

  await safeExecute(
    `DELETE FROM answer_comments WHERE comment_id = ? AND user_id = ?`,
    [Number(commentId), Number(userId)]
  );

  return {
    deleted: true,
    commentId: Number(commentId),
  };
};
