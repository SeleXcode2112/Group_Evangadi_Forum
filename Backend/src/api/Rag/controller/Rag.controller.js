import path from "path";
import { promises as fs } from "fs";
import { StatusCodes } from "http-status-codes";
import {
    getDocumentMetaService,
    assertOwnedDocument,
} from "../service/Rag.service.js";
import { NotFoundError } from "../../../utils/errors/index.js";

/**
 * ============================================================================
 * TASK: T-24 - Get RAG Document Metadata Controller
 * Endpoint: GET /api/rag/documents/:documentId
 * ============================================================================
 * 1. Reads documentId from req.params.
 * 2. Reads authenticated userId from req.user.id.
 * 3. Delegates query to getDocumentMetaService.
 * 4. Returns HTTP 200 OK with success message and document payload.
 */
export const getDocumentMetaController = async (req, res, next) => {
    try {
        const { documentId } = req.params;
        const userId = req.user.id;

        const document = await getDocumentMetaService({
            documentId,
            userId,
        });

        res.status(StatusCodes.OK).json({
            success: true,
            message: "Document fetched successfully.",
            data: document,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * ============================================================================
 * TASK: T-24 - Get RAG Document Metadata Service
 * ============================================================================

/**
 * Absolute path of the folder where uploaded documents are stored.
 * Uses UPLOADS_DIR from .env, falling back to "uploads" in the backend root.
 * Must match the folder used by the upload code.
 */
const UPLOADS_ROOT = path.resolve(process.env.UPLOADS_DIR || "uploads");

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
            },
        );
    } catch (error) {
        next(error);
    }
};
