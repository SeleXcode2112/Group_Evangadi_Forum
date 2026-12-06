import { body, param, query } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";
import { ROLES } from "../../../middleware/require-role.js";
import { ADMIN_MAX_LIMIT } from "../service/admin.service.js";

/**
 * ============================================================================
 * VALIDATION SCHEMAS FOR ADMIN MODULE
 * ============================================================================
 * Every admin endpoint validates its input here before reaching the
 * controller, so the service only ever sees well-formed values.
 * ============================================================================
 */

const paginationRules = [
  query("page")
    .optional()
    .isInt({ min: 1 })
    .withMessage("page must be a positive integer"),
  query("limit")
    .optional()
    .isInt({ min: 1, max: ADMIN_MAX_LIMIT })
    .withMessage(`limit must be between 1 and ${ADMIN_MAX_LIMIT}`),
];

const searchRule = query("search")
  .optional()
  .isString()
  .withMessage("search must be text")
  .bail()
  .trim()
  .isLength({ max: 100 })
  .withMessage("search must be at most 100 characters");

const reasonRule = body("reason")
  .optional({ values: "null" })
  .isString()
  .withMessage("reason must be text")
  .bail()
  .trim()
  .isLength({ max: 255 })
  .withMessage("reason must be at most 255 characters");

const idParam = name =>
  param(name).isInt({ min: 1 }).withMessage(`${name} must be a positive integer`);

// GET /api/admin/users
export const listUsersValidation = [
  ...paginationRules,
  searchRule,
  query("role")
    .optional()
    .isIn(ROLES)
    .withMessage(`role must be one of: ${ROLES.join(", ")}`),
  query("status")
    .optional()
    .isIn(["active", "suspended"])
    .withMessage("status must be 'active' or 'suspended'"),
  validationErrorHandler,
];

// PATCH /api/admin/users/:userId/role
export const updateUserRoleValidation = [
  idParam("userId"),
  body("role")
    .exists()
    .withMessage("role is required")
    .bail()
    .isIn(ROLES)
    .withMessage(`role must be one of: ${ROLES.join(", ")}`),
  validationErrorHandler,
];

// PATCH /api/admin/users/:userId/status
export const updateUserStatusValidation = [
  idParam("userId"),
  body("suspended")
    .exists()
    .withMessage("suspended is required")
    .bail()
    .isBoolean({ strict: true })
    .withMessage("suspended must be true or false"),
  reasonRule,
  validationErrorHandler,
];

// GET /api/admin/questions, GET /api/admin/answers
export const listContentValidation = [
  ...paginationRules,
  searchRule,
  validationErrorHandler,
];

// DELETE /api/admin/questions/:questionId
export const deleteQuestionValidation = [
  idParam("questionId"),
  reasonRule,
  validationErrorHandler,
];

// DELETE /api/admin/answers/:answerId
export const deleteAnswerValidation = [
  idParam("answerId"),
  reasonRule,
  validationErrorHandler,
];

// GET /api/admin/audit-log
export const listAuditLogValidation = [...paginationRules, validationErrorHandler];
