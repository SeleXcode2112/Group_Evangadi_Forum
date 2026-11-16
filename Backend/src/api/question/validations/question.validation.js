import { query } from 'express-validator';
import { validationErrorHandler } from '../../../middleware/validation-handler.js';

export const LIST_QUESTIONS_MAX_LIMIT = 50;
export const KEYWORD_MAX_LENGTH = 200;

/**
 * Validation for GET /api/questions
 *
 * Query params (all optional):
 *  - q     : keyword to search in title and content
 *  - mine  : "true" | "false" — only questions posted by the logged-in user
 *  - page  : positive integer (default 1)
 *  - limit : 1..LIST_QUESTIONS_MAX_LIMIT (default 20)
 *
 * Note: we only *validate* here. Values are normalized in the controller,
 * because Express 5 re-parses `req.query` on every access, so sanitizers
 * that try to overwrite `req.query` values would be lost.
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