import { param } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

/**
 * ============================================================================
 * TASK: T-24 - Get RAG Document Metadata Validation
 * Endpoint: GET /api/rag/documents/:documentId
 * ============================================================================
 * Validates that:
 * 1. documentId path parameter is provided.
 * 2. documentId is a positive integer (min: 1).
 * 3. Formats validation failures into standard HTTP 400 Bad Request responses.
 */
export const documentIdParamValidation = [
  param("documentId")
    .notEmpty()
    .withMessage("Document ID is required")
    .bail()
    .isInt({ min: 1 })
    .withMessage("Document ID must be a positive integer")
    .toInt(),

  validationErrorHandler,
];
