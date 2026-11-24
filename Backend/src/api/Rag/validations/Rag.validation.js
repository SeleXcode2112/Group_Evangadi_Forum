import { body, param } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";
import { BadRequestError } from "../../../utils/errors/index.js";

/**
 * ============================================================================
 * TASK: T-24 - Get RAG Document Metadata Validation
 * Endpoint: GET /api/rag/documents/:documentId
 * ============================================================================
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

/**
 * ============================================================================
 * TASK: T-22 - Upload RAG Document Validation
 * Endpoint: POST /api/rag/documents/upload
 * ============================================================================
 * Validates that:
 * 1. A file was parsed by multer onto req.file.
 * 2. The file is a PDF (MIME type or .pdf extension).
 * 3. Optional title (if provided in FormData) is a non-empty string.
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
 * Validates documentId param and optional chunking parameters.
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
