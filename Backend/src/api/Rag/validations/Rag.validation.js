// ============================================================================
// RAG VALIDATION SCHEMAS (Rag.validation.js)
// ============================================================================
// Express-validator validation chains and sanitizers for all Knowledge Base
// (RAG) endpoints in Milestone 3.
// Enforces positive integer IDs, valid PDF files, chunk sizes, and search queries.
// ============================================================================

import { body, param, query } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";
import { BadRequestError } from "../../../utils/errors/index.js";

/**
 * ============================================================================
 * TASK: T-24 - Document ID Path Parameter Validation
 * Endpoint: GET /api/rag/documents/:documentId (shared across :documentId routes)
 *
 * Workflow Steps:
 * 1. Verify :documentId exists in path params (bail early if empty).
 * 2. Enforce positive integer (>= 1) and cast to JS number via .toInt().
 * 3. Forward any invalid param (e.g., "abc", "0") as HTTP 400 Bad Request.
 * ============================================================================
 */
export const documentIdParamValidation = [
  // Validate :documentId as positive integer >= 1 to prevent invalid SQL lookups
  param("documentId")
    .notEmpty()
    .withMessage("Document ID is required")
    .bail() // Stop running further checks on this field if missing
    .isInt({ min: 1 })
    .withMessage("Document ID must be a positive integer")
    .toInt(),

  // Intercept any express-validator errors and return HTTP 400
  validationErrorHandler,
];

/**
 * ============================================================================
 * TASK: T-22 - Upload RAG Document Validation
 * Endpoint: POST /api/rag/documents/upload
 * ============================================================================
 * Validates that:
 * 1. Optional document title is a string between 1 and 255 characters.
 * 2. Multer parsed a valid file onto req.file.
 * 3. The file is strictly a PDF by MIME type or .pdf file extension.
 */
export const uploadDocumentValidation = [
  body("title")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Title must be a string")
    .trim()
    .isLength({ min: 1, max: 255 })
    .withMessage("Title must be between 1 and 255 characters"),

  validationErrorHandler,

  // Custom middleware: check file presence and enforce PDF format
  (req, _res, next) => {
    if (!req.file) {
      return next(new BadRequestError("PDF file is required."));
    }

    const isPdf =
      req.file.mimetype === "application/pdf" ||
      req.file.originalname.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      return next(new BadRequestError("Accepted format: PDF only."));
    }

    return next();
  },
];

/**
 * ============================================================================
 * TASK: T-22 - Process RAG Document Validation (Chunking & Embedding)
 * Endpoint: POST /api/rag/documents/:documentId/process
 * ============================================================================
 * Validates documentId path parameter and optional text chunking settings.
 * - chunkSize: Optional integer between 200 and 10,000 characters (default: 1000).
 * - overlap: Optional integer between 0 and 2,000 characters (default: 150).
 */
export const processDocumentValidation = [
  ...documentIdParamValidation.slice(0, -1),

  body("chunkSize")
    .optional()
    .isInt({ min: 200, max: 10000 })
    .withMessage("chunkSize must be an integer between 200 and 10000")
    .toInt(),

  body("overlap")
    .optional()
    .isInt({ min: 0, max: 2000 })
    .withMessage("overlap must be an integer between 0 and 2000")
    .toInt(),

  validationErrorHandler,
];

/**
 * ============================================================================
 * TASK: T-23 - Semantic Search in RAG Document Validation
 * Endpoint: GET /api/rag/documents/:documentId/search
 * ============================================================================
 * Validates search query and vector search hyperparameters:
 * - documentId: Must be a positive integer.
 * - query: Required search string between 1 and 1000 characters.
 * - k: Optional top-k count between 1 and 20 (default: 5).
 * - threshold: Optional minimum cosine similarity float between 0 and 1.
 */
export const searchInDocumentValidation = [
  param("documentId")
    .notEmpty()
    .withMessage("Document ID is required")
    .bail()
    .isInt({ min: 1 })
    .withMessage("Document ID must be a positive integer")
    .toInt(),

  query("query")
    .notEmpty()
    .withMessage("Search query is required")
    .bail()
    .isString()
    .withMessage("Search query must be a string")
    .bail()
    .trim()
    .isLength({ min: 1, max: 1000 })
    .withMessage("Search query must be between 1 and 1000 characters"),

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

/**
 * ============================================================================
 * TASK: T-23 - AI Query Grounded in RAG Document Validation
 * Endpoint: POST /api/rag/documents/:documentId/query
 * ============================================================================
 * Validates:
 * - documentId: Must be a positive integer (path param).
 * - query: Required question string between 1 and 1000 characters (JSON body).
 * - k: Optional number of chunks to use as context, between 1 and 20.
 */
export const queryDocumentValidation = [
  param("documentId")
    .notEmpty()
    .withMessage("Document ID is required")
    .bail()
    .isInt({ min: 1 })
    .withMessage("Document ID must be a positive integer")
    .toInt(),

  body("query")
    .notEmpty()
    .withMessage("Query is required")
    .bail()
    .isString()
    .withMessage("Query must be a string")
    .bail()
    .trim()
    .isLength({ min: 1, max: 1000 })
    .withMessage("Query must be between 1 and 1000 characters"),

  body("k")
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage("k must be an integer between 1 and 20")
    .toInt(),

  validationErrorHandler,
];
