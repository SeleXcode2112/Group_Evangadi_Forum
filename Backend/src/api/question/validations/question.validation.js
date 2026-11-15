import { param, query } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

export const similarQuestionsValidation = [
  param("questionHash")
    .notEmpty()
    .withMessage("Question hash is required")
    .isString()
    .withMessage("Question hash must be a string")
    .matches(/^[0-9a-fA-F]{16}$/)
    .withMessage("Question hash must be a 16-character hexadecimal string"),
  query("k")
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage("k must be an integer between 1 and 20")
    .toInt(),
  query("threshold")
    .optional()
    .isFloat({ min: 0, max: 1 })
    .withMessage("threshold must be a float between 0 and 1")
    .toFloat(),
  validationErrorHandler,
];

export const getSimilarQuestionsValidation = similarQuestionsValidation;
