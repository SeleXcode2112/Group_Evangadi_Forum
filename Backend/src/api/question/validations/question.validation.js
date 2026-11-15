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
