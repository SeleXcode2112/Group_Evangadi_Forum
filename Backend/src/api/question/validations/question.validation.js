import { body, param, query } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";
export const getSingleQuestionValidation = [
  param("questionHash")
    .isString()
    .withMessage("Question hash is required")
    .matches(/^[a-f0-9]{16}$/)
    .withMessage("Question hash must be a 16-character lowercase hex string"),
  validationErrorHandler,
];
=======


export const generateQuestionDraftCoachValidation = [
    // Title is optional; an empty string counts as "not provided".
    // express-validator v6: use .optional({ checkFalsy: true }) instead.
    body("title")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Question title must be a string")
        .bail()
        .trim()
        .isLength({ min: 5, max: 255 })
        .withMessage("Question title must be between 5 and 255 characters"),

    // Content is required
    body("content")
        .notEmpty()
        .withMessage("Question content is required")
        .bail()
        .isString()
        .withMessage("Question content must be a string")
        .bail()
        .trim()
        .isLength({ min: 10, max: 10000 })
        .withMessage(
            "Question content must be between 10 and 10000 characters",
        ),

    validationErrorHandler,

// ==========================================
// Similar Questions Validation
// ==========================================

 const getSimilarQuestionsValidation = [
  param('questionHash')
    .notEmpty()
    .withMessage('Question hash is required')
    .isString()
    .withMessage('Question hash must be a string')
    .matches(/^[0-9a-fA-F]{16}$/)
    .withMessage('Question hash must be a 16-character hexadecimal string'),

  query('k')
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage('k must be an integer between 1 and 20')
    .toInt(),

  query('threshold')
    .optional()
    .isFloat({ min: 0, max: 1 })
    .withMessage('threshold must be a float between 0 and 1')
    .toFloat(),

  validationErrorHandler,
];

export default getSimilarQuestionsValidation;

// ==========================================
// List Questions Validation
// ==========================================

export const LIST_QUESTIONS_MAX_LIMIT = 50;
export const KEYWORD_MAX_LENGTH = 200;

/**
 * Validation for GET /api/questions
 *
 * Query params:
 *  - q     : keyword
 *  - mine  : "true" | "false"
 *  - page  : positive integer
 *  - limit : 1..LIST_QUESTIONS_MAX_LIMIT
 */
export const listQuestionsValidation = [
  query('q')
    .optional()
    .isString()
    .withMessage('Search keyword must be a string')
    .isLength({ max: KEYWORD_MAX_LENGTH })
    .withMessage(
      `Search keyword must be at most ${KEYWORD_MAX_LENGTH} characters long`,
    ),

  query('mine')
    .optional()
    .isIn(['true', 'false'])
    .withMessage('mine must be either "true" or "false"'),

  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: LIST_QUESTIONS_MAX_LIMIT })
    .withMessage(
      `limit must be an integer between 1 and ${LIST_QUESTIONS_MAX_LIMIT}`,
    ),

  validationErrorHandler,
];

// *******************************************
// START: Semantic search check, by RG for task 11
// *******************************************

// The shortest search text we accept.
export const SEARCH_QUERY_MIN_LENGTH = 5;

// The most results a user can ask for.
export const SEARCH_MAX_K = 20;

// This checks the request: GET /api/questions/search
//
// 1. query     -> the words to search. Required. At least 5 characters.
// 2. k         -> how many results. Optional. From 1 to 20.
// 3. threshold -> how alike a question must be. Optional. From 0 to 1.
//
// If something is wrong, the user gets a 400 error.
// We only CHECK here. The controller changes text into numbers.
// (The "query" and "validationErrorHandler" imports are at the top of
// this file, so we reuse them and add no new import.)
export const searchQuestionsSemanticValidation = [
  query('query')
    .notEmpty()
    .withMessage('query is required')
    .isString()
    .withMessage('query must be a string')
    // Spaces at the start and end do not count as letters.
    .custom(value => value.trim().length >= SEARCH_QUERY_MIN_LENGTH)
    .withMessage(
      `query must be at least ${SEARCH_QUERY_MIN_LENGTH} characters long`,
    ),

  query('k')
    .optional()
    .isInt({ min: 1, max: SEARCH_MAX_K })
    .withMessage(`k must be an integer between 1 and ${SEARCH_MAX_K}`),

  query('threshold')
    .optional()
    .isFloat({ min: 0, max: 1 })
    .withMessage('threshold must be a number between 0 and 1'),

  validationErrorHandler,
];

// *******************************************
// END: Semantic search check, by RG for task 11
// *******************************************

