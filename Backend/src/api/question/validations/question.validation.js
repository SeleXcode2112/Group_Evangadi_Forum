
import { param, query } from 'express-validator';
import { validationErrorHandler } from '../../../middleware/validation-handler.js';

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
