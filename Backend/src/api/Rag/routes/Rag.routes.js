import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";
import { getDocumentMetaController } from "../controller/Rag.controller.js";
import { documentIdParamValidation } from "../validations/Rag.validation.js";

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
  getDocumentMetaController
);

export default router;
