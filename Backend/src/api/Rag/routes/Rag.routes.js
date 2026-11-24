import express from 'express';
import { authenticateUser } from '../../../middleware/authentication.js';
import { searchInDocumentController } from '../controller/Rag.controller.js';
import { searchInDocumentValidation } from '../validations/Rag.validation.js';

const router = express.Router();

// Protect all RAG routes with authentication
router.use(authenticateUser);

/**
 * @route  GET /api/rag/documents/:documentId/search
 * @desc   Perform semantic vector search in a specific RAG document
 * @access Protected
 */
router.get(
  '/documents/:documentId/search',
  searchInDocumentValidation,
  searchInDocumentController
);

export default router;
