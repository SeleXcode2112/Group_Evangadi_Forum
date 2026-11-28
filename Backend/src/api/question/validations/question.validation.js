import { body, param, query } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

/**
 * ============================================================================
 * VALIDATION SCHEMAS FOR QUESTION MODULE
 * ============================================================================
 * This file contains express-validator middleware for validating incoming
 * requests across Question-related endpoints:
 * - T-10: Get Single Question Details (GET /api/questions/:questionHash)
 * - T-17: AI Question Draft Coach (POST /api/questions/draft-coach)
 * - T-11: Find Similar Questions (GET /api/questions/:questionHash/similar)
 * - T-10: List Questions (GET /api/questions)
 * - T-11: Semantic Search Questions (GET /api/questions/search)
 * - T-18: AI Answer Fit Evaluation (POST /api/questions/:questionHash/answer-fit)
 * ============================================================================
 */
// ============================================================================
// TASK: T-09 - Create Question & Auto-Embed Validation
// Endpoint: POST /api/questions
// Description: Validates question input before creating it
// ============================================================================
export const createQuestionValidation = [
  body('title')
    .notEmpty()
    .withMessage('Title is required')
    .isString()
    .withMessage('Title must be a string')
    .trim()
    .isLength({ min: 5, max: 255 })
    .withMessage('Title must be between 5 and 255 characters long'),
  body('content')
    .notEmpty()
    .withMessage('Content is required')
    .isString()
    .withMessage('Content must be a string')
    .trim()
    .isLength({ min: 10 })
    .withMessage('Content must be at least 10 characters long'),

  validationErrorHandler,
];

// ============================================================================
// TASK: T-10 - Get Single Question Details Validation
// Endpoint: GET /api/questions/:questionHash
// Description: Validates that questionHash in path param is a 16-char hex string
// ============================================================================
export const getSingleQuestionValidation = [
  param("questionHash")
    .notEmpty()
    .withMessage("Question hash is required")
    .bail()
    .isString()
    .withMessage("Question hash must be a string")
    .bail()
    .matches(/^[a-f0-9]{16}$/i)
    .withMessage("Question hash must be a 16-character lowercase hex string"),

  validationErrorHandler,
];

// ============================================================================
// TASK: T-17 - AI Question Draft Coach Validation
// Endpoint: POST /api/questions/draft-coach
// Description: Validates draft question input before passing to Gemini AI
// ============================================================================
export const generateQuestionDraftCoachValidation = [
  // Title is optional for drafting; if provided, validate length
  body("title")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Question title must be a string")
    .bail()
    .trim()
    .isLength({ min: 5, max: 255 })
    .withMessage("Question title must be between 5 and 255 characters"),

  // Content is required for AI to evaluate
  body("content")
    .notEmpty()
    .withMessage("Question content is required")
    .bail()
    .isString()
    .withMessage("Question content must be a string")
    .bail()
    .trim()
    .isLength({ min: 10, max: 10000 })
    .withMessage("Question content must be between 10 and 10000 characters"),

  validationErrorHandler,
];

// ============================================================================
// TASK: T-11 - Find Similar Questions Validation
// Endpoint: GET /api/questions/:questionHash/similar
// Description: Validates questionHash, k (limit), and cosine similarity threshold
// ============================================================================
export const getSimilarQuestionsValidation = [
  param("questionHash")
    .notEmpty()
    .withMessage("Question hash is required")
    .bail()
    .isString()
    .withMessage("Question hash must be a string")
    .bail()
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

// Default export for backward compatibility
export default getSimilarQuestionsValidation;

// ============================================================================
// TASK: T-10 - List Questions Validation
// Endpoint: GET /api/questions
// Description: Validates search keyword (q or search), mine filter, page, limit
// ============================================================================
export const LIST_QUESTIONS_MAX_LIMIT = 100;
export const KEYWORD_MAX_LENGTH = 200;

export const listQuestionsValidation = [
  // Keyword search parameter (supports 'q' and 'search')
  query("q")
    .optional()
    .isString()
    .withMessage("Search keyword must be a string")
    .isLength({ max: KEYWORD_MAX_LENGTH })
    .withMessage(
      `Search keyword must be at most ${KEYWORD_MAX_LENGTH} characters long`
    ),

  query("search")
    .optional()
    .isString()
    .withMessage("Search keyword must be a string")
    .isLength({ max: KEYWORD_MAX_LENGTH })
    .withMessage(
      `Search keyword must be at most ${KEYWORD_MAX_LENGTH} characters long`
    ),

  // Filter for authenticated user's own questions
  query("mine")
    .optional()
    .isIn(["true", "false", true, false])
    .withMessage('mine must be either "true" or "false"'),

  query("page")
    .optional()
    .isInt({ min: 1 })
    .withMessage("page must be a positive integer"),

  query("limit")
    .optional()
    .isInt({ min: 1, max: LIST_QUESTIONS_MAX_LIMIT })
    .withMessage(
      `limit must be an integer between 1 and ${LIST_QUESTIONS_MAX_LIMIT}`
    ),

  validationErrorHandler,
];

// Alias getQuestionsValidation as defined in task T-10 specification
export const getQuestionsValidation = listQuestionsValidation;

// ============================================================================
// TASK: T-11 - Semantic Search Questions Validation
// Endpoint: GET /api/questions/search
// Description: Validates natural language query, top-k results, similarity threshold
// ============================================================================
export const SEARCH_QUERY_MIN_LENGTH = 5;
export const SEARCH_MAX_K = 20;

export const searchQuestionsSemanticValidation = [
  query("query")
    .notEmpty()
    .withMessage("query is required")
    .bail()
    .isString()
    .withMessage("query must be a string")
    .bail()
    .custom((value) => value.trim().length >= SEARCH_QUERY_MIN_LENGTH)
    .withMessage(
      `query must be at least ${SEARCH_QUERY_MIN_LENGTH} characters long`
    ),

  query("k")
    .optional()
    .isInt({ min: 1, max: SEARCH_MAX_K })
    .withMessage(`k must be an integer between 1 and ${SEARCH_MAX_K}`),

  query("threshold")
    .optional()
    .isFloat({ min: 0, max: 1 })
    .withMessage("threshold must be a number between 0 and 1"),

  validationErrorHandler,
];

// ============================================================================
// TASK: T-18 - AI Answer Fit Evaluation Validation
// Endpoint: POST /api/questions/:questionHash/answer-fit
// Description: Validates questionHash parameter and draft answer body before AI processing
//
// Workflow Steps:
// 1. Verify questionHash exists in path parameter and conforms to 16-character hexadecimal format.
// 2. Verify answer text exists (supports answerText or answerContent) and is >= 20 characters.
// 3. Catch validation violations and format into clean HTTP 400 Bad Request error.
// ============================================================================
export const assessAnswerAgainstQuestionValidation = [
  // 1. Validate route path parameter :questionHash (16-char hex)
  param("questionHash")
    .notEmpty()
    .withMessage("Question hash is required")
    .bail()
    .isString()
    .withMessage("Question hash must be a string")
    .bail()
    .matches(/^[0-9a-fA-F]{16}$/)
    .withMessage("Question hash must be a 16-character hexadecimal string"),

  // 2. Validate request body: answerText (required, string, min 20 chars)
  body("answerText")
    .notEmpty()
    .withMessage("Answer text is required")
    .bail()
    .isString()
    .withMessage("Answer text must be a string")
    .bail()
    .trim()
    .isLength({ min: 20 })
    .withMessage("Answer text must be at least 20 characters long"),

  validationErrorHandler,
];

// Export alias for flexible naming conventions across routes
export const assessAnswerFitValidation = assessAnswerAgainstQuestionValidation;

// ============================================================================
// TASK: Delete Question Validation
// Endpoint: DELETE /api/questions/:questionHash
// Description: Validates that questionHash is a valid 16-character hex string
// ============================================================================
export const deleteQuestionValidation = [
  param("questionHash")
    .notEmpty()
    .withMessage("Question hash is required")
    .bail()
    .isString()
    .withMessage("Question hash must be a string")
    .bail()
    .matches(/^[0-9a-fA-F]{16}$/)
    .withMessage("Question hash must be a 16-character hexadecimal string"),

  validationErrorHandler,
];

// ============================================================================
// TASK: Update Question Validation
// Endpoint: PUT /api/questions/:questionHash
// ============================================================================
export const updateQuestionValidation = [
  param("questionHash")
    .notEmpty()
    .withMessage("Question hash is required")
    .bail()
    .isString()
    .withMessage("Question hash must be a string")
    .bail()
    .matches(/^[0-9a-fA-F]{16}$/)
    .withMessage("Question hash must be a 16-character hexadecimal string"),

  body("title")
    .notEmpty()
    .withMessage("Title is required")
    .bail()
    .isString()
    .withMessage("Title must be a string")
    .bail()
    .trim()
    .isLength({ min: 5, max: 255 })
    .withMessage("Title must be between 5 and 255 characters"),

  body("content")
    .notEmpty()
    .withMessage("Content is required")
    .bail()
    .isString()
    .withMessage("Content must be a string")
    .bail()
    .trim()
    .isLength({ min: 10 })
    .withMessage("Content must be at least 10 characters long"),

  validationErrorHandler,
];

// Alias for like/status parameter validation
export const questionHashParamValidation = deleteQuestionValidation;
