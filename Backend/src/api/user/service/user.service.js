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
    "SELECT user_id, first_name, last_name, email, bio, avatar FROM users WHERE user_id = ? LIMIT 1";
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

// Known technical topic keywords surfaced as expertise badges from authored posts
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

// Extract plain snippet text from stored rich HTML content
const toPlainPreview = (html = "", maxLen = 170) => {
  const clean = String(html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
};

// Infer top recurring cohort topics across a member's questions and answers
const extractTopTopics = (items = [], limit = 6) => {
  const counts = {};
  for (const item of items) {
    const text = `${item.title || ""} ${item.content || ""}`
      .replace(/<[^>]*>/g, " ")
      .toLowerCase();
    for (const topic of TOPIC_KEYWORDS) {
      const pattern = new RegExp(`\\b${topic}\\b`, "i");
      if (pattern.test(text)) {
        counts[topic] = (counts[topic] || 0) + 1;
      }
    }
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
};

// Guarantee reaction/like tables exist before counting likes on a fresh DB
const ensureEngagementTables = async () => {
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS question_likes (
            user_id INT NOT NULL,
            question_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, question_id),
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
            FOREIGN KEY (question_id) REFERENCES questions(question_id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    [],
  );
  await safeExecute(
    `CREATE TABLE IF NOT EXISTS answer_reactions (
            user_id INT NOT NULL,
            answer_id INT NOT NULL,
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
 * Returns a member's public portfolio: bio, reputation, cohort rank,
 * contribution metrics, inferred expertise topics, and recent Q&A activity.
 * Email and sensitive credentials are never returned.
 * @param {number} memberId
 */
export const getPublicMemberProfileService = async (memberId) => {
  const numericId = Number(memberId);
  const userRows = await safeExecute(
    `SELECT
            user_id,
            first_name,
            last_name,
            avatar,
            bio,
            COALESCE(reputation, 0) AS reputation,
            created_at
         FROM users
         WHERE user_id = ?
         LIMIT 1`,
    [numericId],
  );

  if (!userRows || userRows.length === 0) {
    throw new NotFoundError("Member not found.");
  }

  await ensureEngagementTables();

  const u = userRows[0];
  const reputation = Number(u.reputation || 0);

  const [statsRows, questionRows, answerRows] = await Promise.all([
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
      [numericId, numericId, numericId, numericId, numericId, numericId],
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
      [numericId],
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
      [numericId],
    ),
  ]);

  const s = statsRows[0] || {};

  const questions = questionRows.map((q) => ({
    id: q.id,
    questionHash: q.questionHash,
    title: q.title,
    preview: toPlainPreview(q.content),
    createdAt: q.createdAt,
    answerCount: Number(q.answerCount || 0),
    hasAcceptedAnswer: Boolean(q.hasAcceptedAnswer),
    likesCount: Number(q.likesCount || 0),
    viewCount: Number(q.viewCount || 0),
  }));

  const answers = answerRows.map((a) => ({
    id: a.id,
    questionHash: a.questionHash,
    questionTitle: a.questionTitle,
    preview: toPlainPreview(a.content),
    isAccepted: Boolean(a.isAccepted),
    likesCount: Number(a.likesCount || 0),
    createdAt: a.createdAt,
  }));

  const topTopics = extractTopTopics([
    ...questionRows.map((q) => ({ title: q.title, content: q.content })),
    ...answerRows.map((a) => ({ title: a.questionTitle, content: a.content })),
  ]);

  const fullName = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();

  return {
    member: {
      id: u.user_id,
      firstName: u.first_name,
      lastName: u.last_name,
      fullName: fullName || "Community Member",
      avatar: u.avatar || null,
      bio: u.bio || "",
      joinedAt: u.created_at,
    },
    stats: {
      reputation,
      questionsAsked: Number(s.questionsAsked || 0),
      answersPosted: Number(s.answersPosted || 0),
      acceptedSolutions: Number(s.acceptedSolutions || 0),
      commentsPosted: Number(s.commentsPosted || 0),
      likesReceived:
        Number(s.questionLikesReceived || 0) +
        Number(s.answerLikesReceived || 0),
    },
    topTopics,
    questions,
    answers,
  };
};

/**
 * Permanently deletes the authenticated user's account and associated files
 * after verifying their current password. Database rows cascade automatically.
 * @param {number} userId
 * @param {{ password: string }} params
 */
export const deleteAccountService = async (userId, { password }) => {
  const numericId = Number(userId);
  const rows = await safeExecute(
    "SELECT user_id, password_hash, avatar FROM users WHERE user_id = ? LIMIT 1",
    [numericId],
  );

  if (!rows || rows.length === 0) {
    throw new NotFoundError("User not found.");
  }

  const user = rows[0];
  const isMatch = await bcrypt.compare(
    String(password || ""),
    user.password_hash,
  );
  if (!isMatch) {
    throw new UnauthenticatedError(
      "Incorrect password. Account deletion cancelled.",
    );
  }

  const docRows = await safeExecute(
    "SELECT storage_path FROM documents WHERE user_id = ?",
    [numericId],
  );

  await safeExecute("DELETE FROM users WHERE user_id = ?", [numericId]);

  // Remove uploaded local files owned by this user best-effort
  if (
    typeof user.avatar === "string" &&
    user.avatar.includes("/uploads/avatars/")
  ) {
    const avatarFile = path.basename(user.avatar.split("?")[0]);
    if (avatarFile) {
      await fs.unlink(path.join(AVATARS_DIR, avatarFile)).catch(() => {});
    }
  }

  for (const doc of docRows || []) {
    if (doc?.storage_path) {
      await fs.unlink(doc.storage_path).catch(() => {});
    }
  }

  return { deleted: true };
};
