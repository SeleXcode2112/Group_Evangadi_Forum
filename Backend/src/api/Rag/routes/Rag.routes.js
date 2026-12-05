// ============================================================================
// RAG ROUTES DEFINITION (Rag.routes.js)
// ============================================================================
// Defines all API route endpoints for Milestone 3: Knowledge Base (RAG).
// All routes in this module are protected by JWT Bearer token authentication.
// Endpoints cover:
// - Document listing and deletion
// - Multer PDF file uploading and background chunking/embedding
// - Semantic vector search within uploaded documents
// - Document metadata retrieval and inline PDF streaming
// ============================================================================

import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";
import { uploadPdf } from "../config/Rag.upload.config.js";
import {
  listDocumentsController,
  uploadDocumentController,
  processDocumentController,
  deleteDocumentController,
  getDocumentMetaController,
  getDocumentFileController,
  searchInDocumentController,
  queryDocumentController,
} from "../controller/Rag.controller.js";
import {
  documentIdParamValidation,
  uploadDocumentValidation,
  processDocumentValidation,
  searchInDocumentValidation,
  queryDocumentValidation,
} from "../validations/Rag.validation.js";

const router = express.Router();

// ----------------------------------------------------------------------------
// GLOBAL MIDDLEWARE: Enforce JWT authentication on ALL RAG endpoints
// ----------------------------------------------------------------------------
router.use(authenticateUser);

/**
 * ============================================================================
 * TASK: T-24 - List User's RAG Documents
 * @route   GET /api/rag/documents
 * @desc    Lists all PDF documents owned by the authenticated user
 * @access  Protected (Requires Bearer token)
 * @flow    Request -> authenticateUser -> listDocumentsController
 * ============================================================================
 */
router.get("/documents", listDocumentsController);

/**
 * ============================================================================
 * TASK: T-22 - Upload RAG Document
 * @route   POST /api/rag/documents/upload
 * @desc    Uploads a PDF file using Multer and initializes DB record as PROCESSING
 * @access  Protected (Requires Bearer token)
 * @flow    Request -> uploadPdf.single("file") -> uploadDocumentValidation -> uploadDocumentController
 * ============================================================================
 */
router.post(
  ["/documents", "/documents/upload"],
  uploadPdf.single("file"),
  ...[].concat(uploadDocumentValidation ?? []),
  uploadDocumentController
);

/**
 * ============================================================================
 * TASK: T-22 - Process RAG Document (Chunking & Embedding)
 * @route   POST /api/rag/documents/:documentId/process
 * @desc    Extracts text from PDF, splits into chunks, and generates Gemini embeddings
 * @access  Protected (Requires Bearer token)
 * @flow    Request -> documentIdParamValidation -> processDocumentValidation -> processDocumentController
 * ============================================================================
 */
router.post(
  "/documents/:documentId/process",
  documentIdParamValidation,
  ...[].concat(processDocumentValidation ?? []),
  processDocumentController
);

/**
 * ============================================================================
 * TASK: T-23 - Semantic Search in RAG Document
 * @route   GET /api/rag/documents/:documentId/search
 * @desc    Performs cosine similarity search against document chunk vectors
 * @access  Protected (Requires Bearer token)
 * @flow    Request -> searchInDocumentValidation -> searchInDocumentController
 * ============================================================================
 */
router.get(
  "/documents/:documentId/search",
  searchInDocumentValidation,
  searchInDocumentController
);

/**
 * ============================================================================
 * TASK: T-23 - AI Query Grounded in RAG Document
 * @route   POST /api/rag/documents/:documentId/query
 * @desc    Answers a question using only the document's most relevant chunks (Gemini)
 * @access  Protected (Requires Bearer token)
 * @flow    Request -> queryDocumentValidation -> queryDocumentController
 * ============================================================================
 */
router.post(
  "/documents/:documentId/query",
  queryDocumentValidation,
  queryDocumentController
);

/**
 * ============================================================================
 * TASK: T-24 - Delete RAG Document
 * @route   DELETE /api/rag/documents/:documentId
 * @desc    Deletes PDF file from disk and cascade-deletes document and vector rows
 * @access  Protected (Requires Bearer token)
 * @flow    Request -> documentIdParamValidation -> deleteDocumentController
 * ============================================================================
 */
router.delete(
  "/documents/:documentId",
  documentIdParamValidation,
  deleteDocumentController
);

/**
 * ============================================================================
 * TASK: T-24 - Get RAG Document Metadata
 * @route   GET /api/rag/documents/:documentId
 * @desc    Fetches document processing status, byte size, and timestamps
 * @access  Protected (Requires Bearer token via authenticateUser)
 *
 * Middleware Execution Chain:
 * 1. authenticateUser: Verifies JWT and attaches req.user.id.
 * 2. documentIdParamValidation: Checks :documentId is a positive integer >= 1.
 * 3. getDocumentMetaController: Queries MySQL verifying user ownership (404 if missing).
 * ============================================================================
 */
router.get(
  "/documents/:documentId",
  documentIdParamValidation,
  getDocumentMetaController
);

/**
 * ============================================================================
 * TASK: T-24 - Stream RAG Document File (PDF Preview)
 * @route   GET /api/rag/documents/:documentId/file
 * @desc    Streams the raw PDF file for authenticated inline preview in the browser
 * @access  Protected (Requires Bearer token)
 * @flow    Request -> documentIdParamValidation -> getDocumentFileController
 * ============================================================================
 */
router.get(
  "/documents/:documentId/file",
  documentIdParamValidation,
  getDocumentFileController
);

export default router;
