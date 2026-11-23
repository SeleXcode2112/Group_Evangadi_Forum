import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";
import {
    getDocumentMetaController,
    getDocumentFileController,
} from "../../Rag/controller/Rag.controller.js";
import { documentIdParamValidation } from "../../Rag/validations/Rag.validation.js";

const router = express.Router();

// Enforce JWT authentication on all RAG endpoints
router.use(authenticateUser);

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
    getDocumentMetaController,
);

/**
 * ============================================================================
 * TASK: T-24 - Get RAG Document Metadata Service
 * ============================================================================
 

/**
 * Streams the PDF file of a user-owned document.
 *
 * @route  GET /api/rag/documents/:documentId/file
 * @access Protected (Requires Bearer token)
 */
router.get(
    "/documents/:documentId/file",
    documentIdParamValidation,
    getDocumentFileController,
);

export default router;
