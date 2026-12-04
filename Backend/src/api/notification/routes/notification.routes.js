// ===== START by RG: notifications =====
import express from "express";
import {
  getNotificationsController,
  markNotificationReadController,
  markAllNotificationsReadController,
  deleteNotificationController,
  clearAllNotificationsController,
} from "../controller/notification.controller.js";
import { authenticateUser } from "../../../middleware/authentication.js";

const router = express.Router();

// Small check: the id in the URL must be a positive whole number
const notificationIdCheck = (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res
      .status(400)
      .json({ msg: "Notification id must be a positive integer" });
  }
  next();
};

/**
 * @route GET /api/notifications
 * @desc List my notifications (newest first) and the unread count
 * @access Protected
 */
router.get("/", authenticateUser, getNotificationsController);

/**
 * @route DELETE /api/notifications
 * @desc Clear all my notifications
 * @access Protected
 */
router.delete("/", authenticateUser, clearAllNotificationsController);

/**
 * @route PATCH /api/notifications/read-all
 * @desc Mark all my notifications as read
 * @access Protected
 */
router.patch("/read-all", authenticateUser, markAllNotificationsReadController);

/**
 * @route PATCH /api/notifications/:id/read
 * @desc Mark one of my notifications as read
 * @access Protected
 */
router.patch(
  "/:id/read",
  authenticateUser,
  notificationIdCheck,
  markNotificationReadController,
);

/**
 * @route DELETE /api/notifications/:id
 * @desc Delete one of my notifications
 * @access Protected
 */
router.delete(
  "/:id",
  authenticateUser,
  notificationIdCheck,
  deleteNotificationController,
);

export default router;
// ===== END by RG: notifications =====