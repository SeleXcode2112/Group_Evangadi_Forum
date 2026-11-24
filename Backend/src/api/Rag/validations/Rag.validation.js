import { param, query } from 'express-validator';
import { validationErrorHandler } from '../../../middleware/validation-handler.js';

/**
 * Validation schema for GET /api/rag/documents/:documentId/search
 * Task: T-23 - Semantic Search in RAG Document
 */
export const searchInDocumentValidation = [
  param('documentId')
    .notEmpty()
    .withMessage('Document ID is required')
    .bail()
    .isInt({ min: 1 })
    .withMessage('Document ID must be a positive integer')
    .toInt(),

  query('query')
    .notEmpty()
    .withMessage('Search query is required')
    .bail()
    .isString()
    .withMessage('Search query must be a string')
    .bail()
    .trim()
    .isLength({ min: 1, max: 1000 })
    .withMessage('Search query must be between 1 and 1000 characters'),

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
