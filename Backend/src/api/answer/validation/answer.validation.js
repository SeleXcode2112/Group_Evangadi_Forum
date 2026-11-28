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
