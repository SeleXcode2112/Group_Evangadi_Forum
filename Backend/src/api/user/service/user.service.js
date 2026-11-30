/**
 * User profile service: get profile info, update name and bio,
 * update password, and update avatar.
 
 
 * Security notes:
 * - All queries use parameterized placeholders (no SQL injection risk).
 * - Password changes require the current password to be verified first.
 * - Avatar is stored as a URL string; actual file upload is handled by multer in the controller.
 */

import bcrypt from "bcryptjs";
import { safeExecute } from "../../../../db/config.js";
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

    const isMatch = await bcrypt.compare(
        currentPassword,
        rows[0].password_hash,
    );
    if (!isMatch)
        throw new UnauthenticatedError("Current password is incorrect.");

    if (newPassword.length < 6) {
        throw new BadRequestError(
            "New password must be at least 6 characters.",
        );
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
