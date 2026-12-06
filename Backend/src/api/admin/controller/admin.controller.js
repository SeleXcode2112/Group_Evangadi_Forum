import { StatusCodes } from "http-status-codes";
import {
  getStatsService,
  listUsersService,
  updateUserRoleService,
  updateUserStatusService,
  listAdminQuestionsService,
  deleteAdminQuestionService,
  listAdminAnswersService,
  deleteAdminAnswerService,
  listAuditLogService,
} from "../service/admin.service.js";

/**
 * ============================================================================
 * ADMIN CONTROLLERS
 * ============================================================================
 * Thin HTTP layer: read the request, call the service, send JSON.
 * The acting staff member (req.user, with role loaded from the DB by
 * authenticateUser) is passed to services as `actor` for permission checks
 * and audit logging.
 * ============================================================================
 */

const actorFrom = req => ({ id: req.user.id, role: req.user.role });

/** Wraps an async handler so thrown errors reach the global errorHandler. */
const handle = fn => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/stats
export const getStatsController = handle(async (req, res) => {
  const stats = await getStatsService();
  res.status(StatusCodes.OK).json({ success: true, ...stats });
});

// GET /api/admin/users
export const listUsersController = handle(async (req, res) => {
  const { search, role, status, page, limit } = req.query;
  const result = await listUsersService({ search, role, status, page, limit });
  res.status(StatusCodes.OK).json({ success: true, ...result });
});

// PATCH /api/admin/users/:userId/role
export const updateUserRoleController = handle(async (req, res) => {
  const user = await updateUserRoleService({
    actor: actorFrom(req),
    userId: Number(req.params.userId),
    role: req.body.role,
  });
  res.status(StatusCodes.OK).json({
    success: true,
    message: "Role updated successfully.",
    user,
  });
});

// PATCH /api/admin/users/:userId/status
export const updateUserStatusController = handle(async (req, res) => {
  const suspended = req.body.suspended === true;
  const user = await updateUserStatusService({
    actor: actorFrom(req),
    userId: Number(req.params.userId),
    suspended,
    reason: req.body.reason || undefined,
  });
  res.status(StatusCodes.OK).json({
    success: true,
    message: suspended ? "Member suspended." : "Member reactivated.",
    user,
  });
});

// GET /api/admin/questions
export const listQuestionsController = handle(async (req, res) => {
  const { search, page, limit } = req.query;
  const result = await listAdminQuestionsService({ search, page, limit });
  res.status(StatusCodes.OK).json({ success: true, ...result });
});

// DELETE /api/admin/questions/:questionId
export const deleteQuestionController = handle(async (req, res) => {
  const result = await deleteAdminQuestionService({
    actor: actorFrom(req),
    questionId: Number(req.params.questionId),
    reason: req.body?.reason || undefined,
  });
  res.status(StatusCodes.OK).json({
    success: true,
    message: "Question removed.",
    ...result,
  });
});

// GET /api/admin/answers
export const listAnswersController = handle(async (req, res) => {
  const { search, page, limit } = req.query;
  const result = await listAdminAnswersService({ search, page, limit });
  res.status(StatusCodes.OK).json({ success: true, ...result });
});

// DELETE /api/admin/answers/:answerId
export const deleteAnswerController = handle(async (req, res) => {
  const result = await deleteAdminAnswerService({
    actor: actorFrom(req),
    answerId: Number(req.params.answerId),
    reason: req.body?.reason || undefined,
  });
  res.status(StatusCodes.OK).json({
    success: true,
    message: "Answer removed.",
    ...result,
  });
});

// GET /api/admin/audit-log
export const listAuditLogController = handle(async (req, res) => {
  const { page, limit } = req.query;
  const result = await listAuditLogService({ page, limit });
  res.status(StatusCodes.OK).json({ success: true, ...result });
});
