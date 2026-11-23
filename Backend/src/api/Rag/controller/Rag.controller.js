import { StatusCodes } from "http-status-codes";
import { getDocumentMetaService } from "../service/Rag.service.js";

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
