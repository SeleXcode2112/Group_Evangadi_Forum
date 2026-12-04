import { body, param, query } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

/**
 * ============================================================================
 * VALIDATION SCHEMAS FOR QUESTION MODULE
 * ============================================================================
 * This file contains express-validator middleware for validating incoming
 * requests across Question-related endpoints.
 *
 * Implemented Tasks:
 * - T-09: Create Question & Auto-Embed
 * - T-10: List Questions and Get Single Question Details
 * - T-11: Find Similar Questions and Semantic Search
 * - T-17: AI Question Draft Coach
 * - T-18: AI Answer Fit Evaluation
 * - Delete, Update, and Like Question validation
 * ============================================================================
 */

// ============================================================================
// TASK: T-09 - Create Question & Auto-Embed Validation
// Endpoint: POST /api/questions
// ============================================================================

export const createQuestionValidation = [
    body("title")
        .notEmpty()
        .withMessage("Title is required")
        .bail()
        .isString()
        .withMessage("Title must be a string")
        .bail()
        .trim()
        .isLength({ min: 5, max: 255 })
        .withMessage("Title must be between 5 and 255 characters long"),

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

// ============================================================================
// TASK: T-10 - Get Single Question Details Validation
// Endpoint: GET /api/questions/:questionHash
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
        .withMessage(
            "Question hash must be a 16-character lowercase hex string",
        ),

    validationErrorHandler,
];

// ============================================================================
// TASK: T-17 - AI Question Draft Coach Validation
// Endpoint: POST /api/questions/draft-coach
// ============================================================================

export const generateQuestionDraftCoachValidation = [
    body("title")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Question title must be a string")
        .bail()
        .trim()
        .isLength({ min: 5, max: 255 })
        .withMessage("Question title must be between 5 and 255 characters"),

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
];

// ============================================================================
// TASK: T-11 - Find Similar Questions Validation
// Endpoint: GET /api/questions/:questionHash/similar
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

// Default export for backward compatibility.
export default getSimilarQuestionsValidation;

// ============================================================================
// TASK: T-10 - List Questions Validation
// Endpoint: GET /api/questions
// ============================================================================

export const LIST_QUESTIONS_MAX_LIMIT = 100;
export const KEYWORD_MAX_LENGTH = 200;

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

function isValidCalendarOrIsoDate(value) {
    if (typeof value !== "string") return false;
    const trimmed = value.trim();
    if (!trimmed) return true;

    if (DATE_ONLY_REGEX.test(trimmed)) {
        const [y, m, d] = trimmed.split("-").map(Number);
        const parsed = new Date(y, m - 1, d);
        return (
            parsed.getFullYear() === y &&
            parsed.getMonth() === m - 1 &&
            parsed.getDate() === d
        );
    }

    if (ISO_DATETIME_REGEX.test(trimmed)) {
        return !Number.isNaN(Date.parse(trimmed));
    }

    return false;
}

export const listQuestionsValidation = [
    query("q")
        .optional()
        .isString()
        .withMessage("Search keyword must be a string")
        .bail()
        .isLength({ max: KEYWORD_MAX_LENGTH })
        .withMessage(
            `Search keyword must be at most ${KEYWORD_MAX_LENGTH} characters long`,
        ),

    query("search")
        .optional()
        .isString()
        .withMessage("Search keyword must be a string")
        .bail()
        .isLength({ max: KEYWORD_MAX_LENGTH })
        .withMessage(
            `Search keyword must be at most ${KEYWORD_MAX_LENGTH} characters long`,
        ),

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
            `limit must be an integer between 1 and ${LIST_QUESTIONS_MAX_LIMIT}`,
        ),

    query("startDate")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("startDate must be a string")
        .bail()
        .custom(isValidCalendarOrIsoDate)
        .withMessage("startDate must be a valid YYYY-MM-DD or ISO-8601 date"),

    query("endDate")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("endDate must be a string")
        .bail()
        .custom(isValidCalendarOrIsoDate)
        .withMessage("endDate must be a valid YYYY-MM-DD or ISO-8601 date")
        .bail()
        .custom((endVal, { req }) => {
            const startVal = req.query?.startDate;
            if (!startVal || !endVal) return true;
            const startTime = DATE_ONLY_REGEX.test(startVal.trim())
                ? new Date(`${startVal.trim()}T00:00:00`).getTime()
                : Date.parse(startVal.trim());
            const endTime = DATE_ONLY_REGEX.test(endVal.trim())
                ? new Date(`${endVal.trim()}T23:59:59.999`).getTime()
                : Date.parse(endVal.trim());
            if (startTime > endTime) {
                throw new Error("startDate cannot be after endDate");
            }
            return true;
        }),

    validationErrorHandler,
];

export const getQuestionsValidation = listQuestionsValidation;

// ============================================================================
// TASK: T-11 - Semantic Search Questions Validation
// Endpoint: GET /api/questions/search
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
            `query must be at least ${SEARCH_QUERY_MIN_LENGTH} characters long`,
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
    // 1. Validate route path parameter :questionHash (16-char hex prevents malformed/injection input)
    param("questionHash")
        .notEmpty()
        .withMessage("Question hash is required")
        .bail() // Stop running subsequent validation rules for this field if empty
        .isString()
        .withMessage("Question hash must be a string")
        .bail()
        .matches(/^[0-9a-fA-F]{16}$/) // Enforce exact 16-character hexadecimal string
        .withMessage("Question hash must be a 16-character hexadecimal string"),

    // 2. Validate request body: accept optional string for 'answerText'
    body("answerText")
        .optional()
        .isString()
        .withMessage("Answer text must be a string"),

    // body("answerContent")
    //     .optional()
    //     .isString()
    //     .withMessage("Answer content must be a string"),

    // 3. Custom validator ensuring at least one valid draft string has >= 20 non-whitespace chars
    body().custom((value, { req }) => {
        // Read whichever property the client sent (answerText or answerContent)
        const answerText = req.body?.answerText;
        const answerContent = req.body?.answerContent;

        const answer =
            typeof answerText === "string" && answerText.trim()
                ? answerText
                : answerContent;

        // AI needs meaningful text to evaluate; short drafts waste Gemini quota
        if (typeof answer !== "string" || answer.trim().length < 20) {
            throw new Error(
                "Answer content is required and must be at least 20 characters long",
            );
        }

        return true; // Return true if validation passes
    }),

    // 4. Intercept validation results; if any errors exist, respond with 400 Bad Request
    validationErrorHandler,
];

// Export alias for flexible naming conventions across routes
export const assessAnswerFitValidation = assessAnswerAgainstQuestionValidation;

// ============================================================================
// ADDITIONAL FUNCTIONALITY: Delete Question Validation
// Endpoint: DELETE /api/questions/:questionHash
// Workflow: Verifies :questionHash is a non-empty 16-char hexadecimal string.
// ============================================================================

export const deleteQuestionValidation = [
    // Validate 16-char hex questionHash before hitting service/DB layer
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
// ADDITIONAL FUNCTIONALITY: Update Question Validation
// Endpoint: PUT /api/questions/:questionHash
// Workflow: Validates 16-char hex hash, title (5-255 chars), and content (min 10 chars).
// ============================================================================

export const updateQuestionValidation = [
    // 1. Verify target question identifier format
    param("questionHash")
        .notEmpty()
        .withMessage("Question hash is required")
        .bail()
        .isString()
        .withMessage("Question hash must be a string")
        .bail()
        .matches(/^[0-9a-fA-F]{16}$/)
        .withMessage("Question hash must be a 16-character hexadecimal string"),

    // 2. Enforce question title bounds (5 to 255 characters)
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

    // 3. Enforce minimum 10 characters for question body content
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

    // 4. Forward any validation errors as HTTP 400 Bad Request
    validationErrorHandler,
];

// Shared alias reused by like toggle, like status, summarize, and bookmark routes.
export const questionHashParamValidation = deleteQuestionValidation;
