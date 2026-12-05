import { body, param } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

export const createAnswerValidation = [
  body("questionId")
    .notEmpty()
    .withMessage("Question id is required")
    .isInt({ min: 1 })
    .withMessage("Question id must be a positive integer")
    .toInt(),
  body("content")
    .notEmpty()
    .withMessage("Answer content is required")
    .isString()
    .withMessage("Answer content must be a string")
    .isLength({ min: 20 })
    .withMessage("Answer content must be at least 20 characters")
    .trim(),
  validationErrorHandler,
];

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Delete & Reaction Param Validation
 * Validates that :answerId is a positive integer >= 1 before DB queries run.
 * ============================================================================
 */
export const deleteAnswerValidation = [
  // Enforce positive integer ID to prevent malformed URL parameters
  param("answerId")
    .notEmpty()
    .withMessage("Answer ID is required")
    .bail()
    .isInt({ min: 1 })
    .withMessage("Answer ID must be a positive integer")
    .toInt(),
  validationErrorHandler,
];

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Update Answer Validation
 * Endpoint: PUT /api/answers/:answerId
 * Validates :answerId (>= 1) and trimmed answer content (min 20 characters).
 * ============================================================================
 */
export const updateAnswerValidation = [
  // 1. Verify target answer ID format
  param("answerId")
    .notEmpty()
    .withMessage("Answer ID is required")
    .bail()
    .isInt({ min: 1 })
    .withMessage("Answer ID must be a positive integer")
    .toInt(),
  // 2. Enforce minimum 20 characters for updated answer content
  body("content")
    .notEmpty()
    .withMessage("Answer content is required")
    .isString()
    .withMessage("Answer content must be a string")
    .isLength({ min: 20 })
    .withMessage("Answer content must be at least 20 characters")
    .trim(),
  // 3. Return HTTP 400 Bad Request if any validation rule fails
  validationErrorHandler,
];

// Shared parameter validator reused by answer like, dislike, status, and accept routes
export const answerIdParamValidation = deleteAnswerValidation;

// Validate creating a follow-up comment under an answer
export const createAnswerCommentValidation = [
  param("answerId")
    .notEmpty()
    .withMessage("Answer ID is required")
    .bail()
    .isInt({ min: 1 })
    .withMessage("Answer ID must be a positive integer")
    .toInt(),
  body("content")
    .notEmpty()
    .withMessage("Comment content is required")
    .isString()
    .withMessage("Comment content must be a string")
    .trim()
    .isLength({ min: 2, max: 1000 })
    .withMessage("Comment must be between 2 and 1000 characters"),
  validationErrorHandler,
];

// Validate :commentId route parameter
export const commentIdParamValidation = [
  param("commentId")
    .notEmpty()
    .withMessage("Comment ID is required")
    .bail()
    .isInt({ min: 1 })
    .withMessage("Comment ID must be a positive integer")
    .toInt(),
  validationErrorHandler,
];

// Validate updating an existing follow-up comment
export const updateAnswerCommentValidation = [
  param("commentId")
    .notEmpty()
    .withMessage("Comment ID is required")
    .bail()
    .isInt({ min: 1 })
    .withMessage("Comment ID must be a positive integer")
    .toInt(),
  body("content")
    .notEmpty()
    .withMessage("Comment content is required")
    .isString()
    .withMessage("Comment content must be a string")
    .trim()
    .isLength({ min: 2, max: 1000 })
    .withMessage("Comment must be between 2 and 1000 characters"),
  validationErrorHandler,
];
