import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";
import { requireRole } from "../../../middleware/require-role.js";
import {
  getStatsController,
  listUsersController,
  updateUserRoleController,
  updateUserStatusController,
  listQuestionsController,
  deleteQuestionController,
  listAnswersController,
  deleteAnswerController,
  listAuditLogController,
} from "../controller/admin.controller.js";
import {
  listUsersValidation,
  updateUserRoleValidation,
  updateUserStatusValidation,
  listContentValidation,
  deleteQuestionValidation,
  deleteAnswerValidation,
  listAuditLogValidation,
} from "../validations/admin.validation.js";

const router = express.Router();

// Every admin route needs a logged-in, non-suspended member with at least
// the moderator role. Some routes below raise the bar to super_admin.
router.use(authenticateUser, requireRole("moderator"));

/**
 * @route  GET /api/admin/stats
 * @desc   Platform totals and 14-day activity for the Overview tab
 * @access Moderator, Super Admin
 */
router.get("/stats", getStatsController);

/**
 * @route  GET /api/admin/users?search=&role=&status=&page=&limit=
 * @desc   List members with search and filters
 * @access Moderator, Super Admin
 */
router.get("/users", listUsersValidation, listUsersController);

/**
 * @route  PATCH /api/admin/users/:userId/role
 * @desc   Change a member's role (user | moderator | super_admin)
 * @access Super Admin
 */
router.patch(
  "/users/:userId/role",
  requireRole("super_admin"),
  updateUserRoleValidation,
  updateUserRoleController,
);

/**
 * @route  PATCH /api/admin/users/:userId/status
 * @desc   Suspend or reactivate a member (only members with a lower role)
 * @access Moderator, Super Admin
 */
router.patch(
  "/users/:userId/status",
  updateUserStatusValidation,
  updateUserStatusController,
);

/**
 * @route  GET /api/admin/questions?search=&page=&limit=
 * @desc   List all questions for moderation
 * @access Moderator, Super Admin
 */
router.get("/questions", listContentValidation, listQuestionsController);

/**
 * @route  DELETE /api/admin/questions/:questionId
 * @desc   Remove a question (and its answers)
 * @access Moderator, Super Admin
 */
router.delete(
  "/questions/:questionId",
  deleteQuestionValidation,
  deleteQuestionController,
);

/**
 * @route  GET /api/admin/answers?search=&page=&limit=
 * @desc   List all answers for moderation
 * @access Moderator, Super Admin
 */
router.get("/answers", listContentValidation, listAnswersController);

/**
 * @route  DELETE /api/admin/answers/:answerId
 * @desc   Remove an answer
 * @access Moderator, Super Admin
 */
router.delete("/answers/:answerId", deleteAnswerValidation, deleteAnswerController);

/**
 * @route  GET /api/admin/audit-log?page=&limit=
 * @desc   History of every staff action
 * @access Super Admin
 */
router.get(
  "/audit-log",
  requireRole("super_admin"),
  listAuditLogValidation,
  listAuditLogController,
);

export default router;
