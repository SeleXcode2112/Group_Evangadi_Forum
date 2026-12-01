

// ===== START by RG: notifications =====
// ===== START by RG: notifications =====
import { safeExecute } from "../../../../db/config.js";
import { NotFoundError } from "../../../utils/errors/index.js";




export const getNotificationsService = async ({ userId }) => {
    const rows = await safeExecute(
        `SELECT id, message, question_hash AS questionHash,
                is_read AS isRead, created_at AS createdAt
         FROM notifications
         WHERE user_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT 50`,
        [userId],
    );

    const unread = await safeExecute(
        "SELECT COUNT(*) AS total FROM notifications WHERE user_id = ? AND is_read = 0",
        [userId],
    );

    return {
        notifications: rows.map((row) => ({
            ...row,
            isRead: Boolean(row.isRead),
        })),
        unreadCount: Number(unread[0]?.total || 0),
    };
};

export const markNotificationReadService = async ({ notificationId, userId }) => {
    const rows = await safeExecute(
        "SELECT id FROM notifications WHERE id = ? AND user_id = ? LIMIT 1",
        [Number(notificationId), userId],
    );

    if (!rows || rows.length === 0) {
        throw new NotFoundError("Notification not found");
    }

    await safeExecute(
        "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
        [Number(notificationId), userId],
    );

    return { id: Number(notificationId), isRead: true };
};

export const markAllNotificationsReadService = async ({ userId }) => {
    await safeExecute(
        "UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0",
        [userId],
    );

    return { allRead: true };
};
// ===== END by RG: notifications =====