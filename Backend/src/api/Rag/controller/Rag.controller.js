import path from "path";
import { promises as fs } from "fs";
import { StatusCodes } from "http-status-codes";
import {
  listDocumentsService,
  uploadDocumentService,
  processDocumentService,
  deleteDocumentService,
  getDocumentMetaService,
  assertOwnedDocument,
  searchInDocumentService,
  queryDocumentService,
} from "../service/Rag.service.js";
import { NotFoundError } from "../../../utils/errors/index.js";

/**
 * ============================================================================
 * Shared Uploads Directory Configuration
 * ============================================================================
 * Absolute path of the folder where uploaded documents are stored.
 * Uses UPLOADS_DIR from .env, falling back to "uploads" in the backend root.
 * Must match the folder used by the upload code.
 */
const UPLOADS_ROOT = path.resolve(process.env.UPLOADS_DIR || "uploads");

/**
 * ============================================================================
 * TASK: T-22 - List RAG Documents Controller
 * Endpoint: GET /api/rag/documents
 * ============================================================================
 */
export const listDocumentsController = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const documents = await listDocumentsService({ userId });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Documents fetched successfully.",
      data: documents,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * ============================================================================
 * TASK: T-22 - Upload RAG Document Controller
 * Endpoint: POST /api/rag/documents/upload
 * ============================================================================
 */
export const uploadDocumentController = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const document = await uploadDocumentService({
      userId,
      file: req.file,
      title: req.body?.title,
    });

    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Document uploaded successfully.",
      data: document,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * ============================================================================
 * TASK: T-22 - Process RAG Document Controller (Chunking & Embedding)
 * Endpoint: POST /api/rag/documents/:documentId/process
 * ============================================================================
 */
export const processDocumentController = async (req, res, next) => {
  try {
    const { documentId } = req.params;
    const userId = req.user.id;

    const result = await processDocumentService({
      documentId,
      userId,
      chunkSize: req.body?.chunkSize,
      overlap: req.body?.overlap,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Document processed successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * ============================================================================
 * TASK: T-23 - Semantic Search in RAG Document Controller
 * Endpoint: GET /api/rag/documents/:documentId/search
 * ============================================================================
 */
export const searchInDocumentController = async (req, res, next) => {
  try {
    const { documentId } = req.params;
    const { query, k, threshold } = req.query;
    const userId = req.user.id;

    const data = await searchInDocumentService({
      documentId: Number(documentId),
      userId,
      query,
      k,
      threshold,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Ranked chunk excerpts",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * ============================================================================
 * TASK: T-22 - Delete RAG Document Controller
 * Endpoint: DELETE /api/rag/documents/:documentId
 * ============================================================================
 */
export const deleteDocumentController = async (req, res, next) => {
  try {
    const { documentId } = req.params;
    const userId = req.user.id;

    const result = await deleteDocumentService({
      documentId,
      userId,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Document deleted successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * ============================================================================
 * TASK: T-24 - Get RAG Document Metadata Controller
 * Endpoint: GET /api/rag/documents/:documentId
 *
 * Workflow Steps:
 * 1. Extract validated documentId from req.params and userId from req.user.id.
 * 2. Call getDocumentMetaService to enforce ownership & fetch DB metadata.
 * 3. Return HTTP 200 OK with standardized JSON envelope ({ success, message, data }).
 * 4. Forward NotFoundError (404) or unexpected errors to global error handler.
 * ============================================================================
 */
export const getDocumentMetaController = async (req, res, next) => {
  try {
    // 1. Read validated documentId and authenticated user ID (never trust client userId)
    const { documentId } = req.params;
    const userId = req.user.id;

    // 2. Query metadata & processing status owned by this user
    const document = await getDocumentMetaService({
      documentId,
      userId,
    });

    // 3. Respond with HTTP 200 OK and formatted metadata payload
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Document fetched successfully.",
      data: document,
    });
  } catch (error) {
    // 4. Pass 404 NotFoundError or DB errors to global error handler
    next(error);
  }
};

/**
 * Streams a user-owned PDF to the client so the browser can render it inline.
 *
 * @route GET /api/rag/documents/:documentId/file
 * @access Protected (requires Bearer token)
 */
export const getDocumentFileController = async (req, res, next) => {
  try {
    const { documentId } = req.params;
    const userId = req.user.id;

    // Verify ownership and get the storage_path (throws 404 if not owned)
    const doc = await assertOwnedDocument({ documentId, userId });

    // Convert the relative storage_path into an absolute path on the server
    const absolutePath = path.resolve(UPLOADS_ROOT, doc.storage_path);

    // Prevent path traversal: the file must be inside the uploads folder
    if (!absolutePath.startsWith(UPLOADS_ROOT + path.sep)) {
      throw new NotFoundError("Document file not found");
    }

    // The DB row can exist while the file is missing, so check the disk
    try {
      await fs.access(absolutePath);
    } catch {
      throw new NotFoundError("Document file not found");
    }

    // Send the PDF inline so the browser displays it instead of downloading it
    res.sendFile(
      absolutePath,
      {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": "inline",
        },
      },
      // Pass file errors to the error handler if nothing was sent yet
      (err) => {
        if (err && !res.headersSent) next(err);
      }
    );
  } catch (error) {
    next(error);
  }
};

/**
 * ============================================================================
 * TASK: T-23 - AI Query Grounded in RAG Document Controller
 * Endpoint: POST /api/rag/documents/:documentId/query
 * Body: { "query": "What is the main topic of this document?", "k": 5 }
 * ============================================================================
 */
export const queryDocumentController = async (req, res, next) => {
  try {
    const { documentId } = req.params;
    const { query, k } = req.body;
    const userId = req.user.id;

    const data = await queryDocumentService({
      documentId: Number(documentId),
      userId,
      query: query.trim(),
      k,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Answer and citations",
      data,
    });
  } catch (error) {
    next(error);
  }
};
