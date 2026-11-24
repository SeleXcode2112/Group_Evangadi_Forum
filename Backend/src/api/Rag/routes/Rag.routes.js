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
} from "../controller/Rag.controller.js";
import {
  documentIdParamValidation,
  uploadDocumentValidation,
  processDocumentValidation,
  searchInDocumentValidation,
} from "../validations/Rag.validation.js";

const router = express.Router();

// Enforce JWT authentication on all RAG endpoints
router.use(authenticateUser);

/**
 * ============================================================================
 * TASK: T-22 - List RAG Documents
 * @route  GET /api/rag/documents
 * @desc   Lists documents owned by the authenticated user
 * @access Protected (Requires Bearer token)
 * ============================================================================
 */
router.get("/documents", listDocumentsController);

/**
 * ============================================================================
 * TASK: T-22 - Upload RAG Document
 * @route  POST /api/rag/documents/upload
 * @desc   Uploads a PDF document via multer and validates it
 * @access Protected (Requires Bearer token)
 * ============================================================================
 */
router.post(
  "/documents/upload",
  uploadPdf.single("file"),
  ...[].concat(uploadDocumentValidation ?? []),
  uploadDocumentController
);

/**
 * ============================================================================
 * TASK: T-22 - Process RAG Document (Chunking & Embedding)
 * @route  POST /api/rag/documents/:documentId/process
 * @desc   Extracts text, chunks it, and generates embeddings for a document
 * @access Protected (Requires Bearer token)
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
 * @route  GET /api/rag/documents/:documentId/search
 * @desc   Perform semantic vector search in a specific RAG document
 * @access Protected (Requires Bearer token)
 * ============================================================================
 */
router.get(
  "/documents/:documentId/search",
  searchInDocumentValidation,
  searchInDocumentController
);

/**
 * ============================================================================
 * TASK: T-22 - Delete RAG Document
 * @route  DELETE /api/rag/documents/:documentId
 * @desc   Deletes a user-owned RAG document and its chunks/file
 * @access Protected (Requires Bearer token)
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
 * @route  GET /api/rag/documents/:documentId
 * @desc   Fetches processing status and metadata for a user-owned document
 * @access Protected (Requires Bearer token)
 * ============================================================================
 */
router.get(
  "/documents/:documentId",
  documentIdParamValidation,
  getDocumentMetaController
);

/**
 * ============================================================================
 * TASK: T-24 - Stream RAG Document File
 * @route  GET /api/rag/documents/:documentId/file
 * @desc   Streams the PDF file of a user-owned document
 * @access Protected (Requires Bearer token)
 * ============================================================================
 */
router.get(
  "/documents/:documentId/file",
  documentIdParamValidation,
  getDocumentFileController
);

export default router;
