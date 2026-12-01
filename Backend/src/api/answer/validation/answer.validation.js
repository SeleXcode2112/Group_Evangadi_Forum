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
 * Validates that :answerId is a positive integer >= 1
 */
export const deleteAnswerValidation = [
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
 * Validates update of answer content (min 20 characters)
 */
export const updateAnswerValidation = [
  param("answerId")
    .notEmpty()
    .withMessage("Answer ID is required")
    .bail()
    .isInt({ min: 1 })
    .withMessage("Answer ID must be a positive integer")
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
