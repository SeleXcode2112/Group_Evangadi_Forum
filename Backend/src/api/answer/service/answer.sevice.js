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
import { BadRequestError, NotFoundError } from "../../../utils/errors/index.js";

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

  return getSingleAnswerService(result.insertId);
};

export const getSingleAnswerService = async (answerId) => {
  const sql = `
    SELECT
      a.answer_id AS id,
      a.question_id AS questionId,
      a.content,
      a.created_at AS createdAt,
      a.updated_at AS updatedAt,
      u.user_id AS userId,
      u.first_name AS firstName,
      u.last_name AS lastName
    FROM answers a
    JOIN users u ON u.user_id = a.user_id
    WHERE a.answer_id = ?
  `;

  const rows = await safeExecute(sql, [Number(answerId)]);

  // Handle case where the answer does not exist or has been deleted
  if (rows.length === 0) {
    throw new NotFoundError("Answer not found");
  }

  const answer = rows[0];

  // Map the flat row columns to your standardized structural application layout
  return {
    id: answer.id,
    questionId: answer.questionId,
    content: answer.content,
    createdAt: answer.createdAt,
    updatedAt: answer.updatedAt,
    author: {
      id: answer.userId,
      firstName: answer.firstName,
      lastName: answer.lastName,
    },
  };
};

const ensureAnswerLikesTable = async () => {
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS answer_likes (
      user_id INT NOT NULL,
      answer_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, answer_id)
    )`,
    []
  );
};

export const deleteAnswerService = async ({ answerId, userId }) => {
  const rows = await safeExecute(`SELECT answer_id, user_id FROM answers WHERE answer_id = ? LIMIT 1`, [Number(answerId)]);
  if (!rows || rows.length === 0) throw new NotFoundError("Answer not found.");
  if (Number(rows[0].user_id) !== Number(userId)) throw new ForbiddenError("You do not have permission to delete this answer.");
  await safeExecute(`DELETE FROM answers WHERE answer_id = ? AND user_id = ?`, [Number(answerId), userId]);
  return { deleted: true, answerId: Number(answerId) };
};

export const updateAnswerService = async ({ answerId, userId, content }) => {
  const rows = await safeExecute(`SELECT answer_id, user_id FROM answers WHERE answer_id = ? LIMIT 1`, [Number(answerId)]);
  if (!rows || rows.length === 0) throw new NotFoundError("Answer not found.");
  if (Number(rows[0].user_id) !== Number(userId)) throw new ForbiddenError("You cannot modify another user's content");
  await safeExecute(`UPDATE answers SET content = ? WHERE answer_id = ? AND user_id = ?`, [content, Number(answerId), userId]);
  return { answerId: Number(answerId), content, updatedAt: new Date().toISOString() };
};
