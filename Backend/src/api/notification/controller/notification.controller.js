// ===== START by RG: notifications =====
import {
    getNotificationsService,
    markNotificationReadService,
    markAllNotificationsReadService,
} from "../service/notification.service.js";

const getUserId = (req) => req.user.id;

export const getNotificationsController = async (req, res, next) => {
    try {
        const data = await getNotificationsService({ userId: getUserId(req) });
        res.status(200).json({
            success: true,
            message: "Notifications fetched successfully",
            data,
        });
    } catch (error) {
        next(error);
    }
};

export const markNotificationReadController = async (req, res, next) => {
    try {
        const data = await markNotificationReadService({
            notificationId: req.params.id,
            userId: getUserId(req),
        });
        res.status(200).json({
            success: true,
            message: "Notification marked as read",
            data,
        });
    } catch (error) {
        next(error);
    }
};

export const markAllNotificationsReadController = async (req, res, next) => {
    try {
        const data = await markAllNotificationsReadService({
            userId: getUserId(req),
        });
        res.status(200).json({
            success: true,
            message: "All notifications marked as read",
            data,
        });
    } catch (error) {
        next(error);
    }
};
// ===== END by RG: notifications =====