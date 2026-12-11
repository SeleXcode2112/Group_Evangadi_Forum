/**
 * User profile service: get profile info, update name and bio,
 * update password, and update avatar.
 
 
 * Security notes:
 * - All queries use parameterized placeholders (no SQL injection risk).
 * - Password changes require the current password to be verified first.
 * - Avatar is stored as a URL string; actual file upload is handled by multer in the controller.
 */

import bcrypt from "bcryptjs";
import path from "path";
import { promises as fs } from "fs";
import { fileURLToPath } from "url";
import { safeExecute } from "../../../../db/config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const AVATARS_DIR = path.resolve(__dirname, "../../../../uploads/avatars");
import {
  BadRequestError,
  UnauthenticatedError,
  NotFoundError,
} from "../../../utils/errors/index.js";

/**
 * Returns the current user's public profile data.
 * @param {number} userId
 */
export const getProfileService = async (userId) => {
  const sql =
    "SELECT user_id, first_name, last_name, email, bio, avatar, role FROM users WHERE user_id = ? LIMIT 1";
  const rows = await safeExecute(sql, [userId]);
  if (rows.length === 0) throw new NotFoundError("User not found.");
  const u = rows[0];
  return {
    id: u.user_id,
    firstName: u.first_name,
    lastName: u.last_name,
    email: u.email,
    bio: u.bio || "",
    avatar: u.avatar || null,
    role: u.role || "user",
  };
};

/**
 * Updates a user's first name, last name, and optional username.
 * @param {number} userId
 * @param {{ firstName, lastName, username? }} data
 */
// export const updateProfileService = async (
//     userId,
//     { firstName, lastName, username },
// ) => {
//     // If username is being set, make sure it is not already taken by someone else
//     if (username) {
//         const conflict = await safeExecute(
//             "SELECT user_id FROM users WHERE username = ? AND user_id != ? LIMIT 1",
//             [username, userId],
//         );
//         if (conflict.length > 0) {
//             throw new BadRequestError("That username is already taken.");
//         }
//     }

//     await safeExecute(
//         "UPDATE users SET first_name = ?, last_name = ?, username = ? WHERE user_id = ?",
//         [firstName, lastName, username || null, userId],
//     );

//     return getProfileService(userId);
// };

export const updateProfileService = async (
  userId,
  { firstName, lastName, bio },
) => {
  await safeExecute(
    "UPDATE users SET first_name = ?, last_name = ?, bio = ? WHERE user_id = ?",
    [firstName, lastName, bio || null, userId],
  );

  return getProfileService(userId);
};

/**
 * Updates a user's password after verifying the current one.
 * @param {number} userId
 * @param {{ currentPassword, newPassword }} data
 */
export const updatePasswordService = async (
  userId,
  { currentPassword, newPassword },
) => {
  const rows = await safeExecute(
    "SELECT password_hash FROM users WHERE user_id = ? LIMIT 1",
    [userId],
  );
  if (rows.length === 0) throw new NotFoundError("User not found.");

  const isMatch = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!isMatch)
    throw new UnauthenticatedError("Current password is incorrect.");

  if (newPassword.length < 6) {
    throw new BadRequestError("New password must be at least 6 characters.");
  }

  const salt = await bcrypt.genSalt(10);
  const hashed = await bcrypt.hash(newPassword, salt);

  await safeExecute("UPDATE users SET password_hash = ? WHERE user_id = ?", [
    hashed,
    userId,
  ]);
};

/**
 * Updates a user's avatar URL.
 * @param {number} userId
 * @param {string} avatarUrl
 */
export const updateAvatarService = async (userId, avatarUrl) => {
  await safeExecute("UPDATE users SET avatar = ? WHERE user_id = ?", [
    avatarUrl,
    userId,
  ]);
  return getProfileService(userId);
};

// Technical topic keywords used to summarize a member's recurring Q&A areas
const TOPIC_KEYWORDS = [
  "javascript",
  "react",
  "node",
  "express",
  "mysql",
  "sql",
  "css",
  "html",
  "python",
  "git",
  "jwt",
  "api",
  "vite",
  "tailwind",
  "typescript",
];

// Convert stored rich-text HTML into a short plain-text preview for profile lists
const toPlainPreview = (htmlContent = "", maximumLength = 170) => {
  const plainText = String(htmlContent || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (plainText.length <= maximumLength) {
    return plainText;
  }

  return `${plainText.slice(0, maximumLength)}…`;
};

// Count recurring coding topics across the member's questions and answers
const extractTopTopics = (postItems = [], maximumTopics = 6) => {
  const topicCounts = {};

  for (const postItem of postItems) {
    const combinedText = `${postItem.title || ""} ${postItem.content || ""}`
      .replace(/<[^>]*>/g, " ")
      .toLowerCase();

    for (const topicKeyword of TOPIC_KEYWORDS) {
      const keywordPattern = new RegExp(`\\b${topicKeyword}\\b`, "i");
      if (keywordPattern.test(combinedText)) {
        topicCounts[topicKeyword] = (topicCounts[topicKeyword] || 0) + 1;
      }
    }
  }

  return Object.entries(topicCounts)
    .sort(
      (firstEntry, secondEntry) =>
        secondEntry[1] - firstEntry[1] ||
        firstEntry[0].localeCompare(secondEntry[0]),
    )
    .slice(0, maximumTopics)
    .map(([name, count]) => ({ name, count }));
};

// Create reaction and like tables if they do not exist yet on a fresh database
const ensureEngagementTables = async () => {
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS question_likes (
            user_id BIGINT NOT NULL,
            question_id BIGINT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, question_id),
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
            FOREIGN KEY (question_id) REFERENCES questions(question_id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    [],
  );
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS answer_reactions (
            user_id BIGINT NOT NULL,
            answer_id BIGINT NOT NULL,
            reaction ENUM('like', 'dislike') NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, answer_id),
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
            FOREIGN KEY (answer_id) REFERENCES answers(answer_id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    [],
  );
};

/**
 * Returns a member's public portfolio: basic identity, bio, reputation,
 * contribution metrics, recurring active topics, and recent questions/answers.
 * Email and password credentials are never exposed.
 * @param {number|string} memberId
 */
export const getPublicMemberProfileService = async (memberId) => {
  const numericMemberId = Number(memberId);

  // 1. Fetch public profile fields for the requested member
  const userRows = await safeExecute(
    `SELECT
            user_id,
            first_name,
            last_name,
            avatar,
            bio,
            role,
            COALESCE(reputation, 0) AS reputation,
            created_at
         FROM users
         WHERE user_id = ?
         LIMIT 1`,
    [numericMemberId],
  );

  if (!userRows || userRows.length === 0) {
    throw new NotFoundError("Member not found.");
  }

  // Ensure like/reaction tables exist before running aggregate counts
  await ensureEngagementTables();

  const userRecord = userRows[0];
  const reputation = Number(userRecord.reputation || 0);

  // 2. Fetch contribution counts, recent questions, and recent answers in parallel
  const [statisticsRows, questionRows, answerRows] = await Promise.all([
    safeExecute(
      `SELECT
                (SELECT COUNT(*) FROM questions q WHERE q.user_id = ?) AS questionsAsked,
                (SELECT COUNT(*) FROM answers a WHERE a.user_id = ?) AS answersPosted,
                (SELECT COUNT(*) FROM answers a WHERE a.user_id = ? AND COALESCE(a.is_accepted, 0) = 1) AS acceptedSolutions,
                (SELECT COUNT(*) FROM answer_comments c WHERE c.user_id = ?) AS commentsPosted,
                (SELECT COUNT(*)
                 FROM question_likes ql
                 INNER JOIN questions q ON q.question_id = ql.question_id
                 WHERE q.user_id = ?) AS questionLikesReceived,
                (SELECT COUNT(*)
                 FROM answer_reactions ar
                 INNER JOIN answers a ON a.answer_id = ar.answer_id
                 WHERE a.user_id = ? AND ar.reaction = 'like') AS answerLikesReceived`,
      [
        numericMemberId,
        numericMemberId,
        numericMemberId,
        numericMemberId,
        numericMemberId,
        numericMemberId,
      ],
    ),
    safeExecute(
      `SELECT
                q.question_id AS id,
                q.question_hash AS questionHash,
                q.title,
                q.content,
                q.created_at AS createdAt,
                (SELECT COUNT(*) FROM answers a WHERE a.question_id = q.question_id) AS answerCount,
                (SELECT COUNT(*) > 0 FROM answers a WHERE a.question_id = q.question_id AND COALESCE(a.is_accepted, 0) = 1) AS hasAcceptedAnswer,
                (SELECT COUNT(*) FROM question_likes ql WHERE ql.question_id = q.question_id) AS likesCount,
                (SELECT COUNT(*) FROM question_views qv WHERE qv.question_id = q.question_id) AS viewCount
             FROM questions q
             WHERE q.user_id = ?
             ORDER BY q.created_at DESC
             LIMIT 15`,
      [numericMemberId],
    ),
    safeExecute(
      `SELECT
                a.answer_id AS id,
                a.content,
                COALESCE(a.is_accepted, 0) AS isAccepted,
                a.created_at AS createdAt,
                q.question_hash AS questionHash,
                q.title AS questionTitle,
                (SELECT COUNT(*) FROM answer_reactions ar WHERE ar.answer_id = a.answer_id AND ar.reaction = 'like') AS likesCount
             FROM answers a
             INNER JOIN questions q ON q.question_id = a.question_id
             WHERE a.user_id = ?
             ORDER BY COALESCE(a.is_accepted, 0) DESC, a.created_at DESC
             LIMIT 15`,
      [numericMemberId],
    ),
  ]);

  const contributionCounts = statisticsRows[0] || {};

  // 3. Format question and answer previews for the frontend activity tabs
  const questions = questionRows.map((questionRow) => ({
    id: questionRow.id,
    questionHash: questionRow.questionHash,
    title: questionRow.title,
    preview: toPlainPreview(questionRow.content),
    createdAt: questionRow.createdAt,
    answerCount: Number(questionRow.answerCount || 0),
    hasAcceptedAnswer: Boolean(questionRow.hasAcceptedAnswer),
    likesCount: Number(questionRow.likesCount || 0),
    viewCount: Number(questionRow.viewCount || 0),
  }));

  const answers = answerRows.map((answerRow) => ({
    id: answerRow.id,
    questionHash: answerRow.questionHash,
    questionTitle: answerRow.questionTitle,
    preview: toPlainPreview(answerRow.content),
    isAccepted: Boolean(answerRow.isAccepted),
    likesCount: Number(answerRow.likesCount || 0),
    createdAt: answerRow.createdAt,
  }));

  // Summarize top recurring topics across both authored questions and answers
  const topTopics = extractTopTopics([
    ...questionRows.map((questionRow) => ({
      title: questionRow.title,
      content: questionRow.content,
    })),
    ...answerRows.map((answerRow) => ({
      title: answerRow.questionTitle,
      content: answerRow.content,
    })),
  ]);

  const fullName = [userRecord.first_name, userRecord.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();

  return {
    member: {
      id: userRecord.user_id,
      firstName: userRecord.first_name,
      lastName: userRecord.last_name,
      fullName: fullName || "Community Member",
      avatar: userRecord.avatar || null,
      bio: userRecord.bio || "",
      role: userRecord.role || "user",
      joinedAt: userRecord.created_at,
    },
    stats: {
      reputation,
      questionsAsked: Number(contributionCounts.questionsAsked || 0),
      answersPosted: Number(contributionCounts.answersPosted || 0),
      acceptedSolutions: Number(contributionCounts.acceptedSolutions || 0),
      commentsPosted: Number(contributionCounts.commentsPosted || 0),
      likesReceived:
        Number(contributionCounts.questionLikesReceived || 0) +
        Number(contributionCounts.answerLikesReceived || 0),
    },
    topTopics,
    questions,
    answers,
  };
};

/**
 * Permanently deletes the authenticated user's account and uploaded files
 * after verifying their current password. Related DB rows cascade automatically.
 * @param {number} userId
 * @param {{ password: string }} params
 */
export const deleteAccountService = async (userId, { password }) => {
  const numericUserId = Number(userId);

  // 1. Load user credentials and avatar path for password check and cleanup
  const userRows = await safeExecute(
    "SELECT user_id, password_hash, avatar FROM users WHERE user_id = ? LIMIT 1",
    [numericUserId],
  );

  if (!userRows || userRows.length === 0) {
    throw new NotFoundError("User not found.");
  }

  const userRecord = userRows[0];

  // 2. Verify current password (returns 400 BadRequestError on mismatch so active session stays intact)
  const isPasswordValid = await bcrypt.compare(
    String(password || ""),
    userRecord.password_hash,
  );
  if (!isPasswordValid) {
    throw new BadRequestError(
      "Incorrect password. Account deletion cancelled.",
    );
  }

  // 3. Collect user's uploaded Knowledge Base PDF paths before deleting the user row
  const userDocumentRows = await safeExecute(
    "SELECT storage_path FROM documents WHERE user_id = ?",
    [numericUserId],
  );

  // 4. Delete the user row (foreign keys with ON DELETE CASCADE remove child records)
  await safeExecute("DELETE FROM users WHERE user_id = ?", [numericUserId]);

  // 5. Remove local uploaded avatar and PDF files best-effort
  if (
    typeof userRecord.avatar === "string" &&
    userRecord.avatar.includes("/uploads/avatars/")
  ) {
    const avatarFilename = path.basename(userRecord.avatar.split("?")[0]);
    if (avatarFilename) {
      await fs.unlink(path.join(AVATARS_DIR, avatarFilename)).catch(() => {});
    }
  }

  for (const documentRow of userDocumentRows || []) {
    if (documentRow?.storage_path) {
      await fs.unlink(documentRow.storage_path).catch(() => {});
    }
  }

  return { deleted: true };
};
