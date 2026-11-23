import { safeExecute } from "../../../../db/config.js";
import { NotFoundError } from "../../../utils/errors/index.js";

/**
 * ============================================================================
 * TASK: T-24 - Get RAG Document Metadata Service
 * ============================================================================
 * Queries the documents table for a record matching both documentId and userId.
 *
 * Security & Data Isolation:
 * - By enforcing `WHERE document_id = ? AND user_id = ?`, users cannot view
 *   the metadata, processing status, or storage paths of other users' PDFs.
 * - If the document does not exist OR belongs to another user, throws NotFoundError
 *   (which translates to HTTP 404 Not Found) to avoid leaking document existence.
 *
 * @param {Object} params
 * @param {number} params.documentId - The numeric ID of the document
 * @param {number} params.userId - The authenticated user's ID from JWT
 * @returns {Promise<Object>} The document record
 */
export const getDocumentMetaService = async ({ documentId, userId }) => {
    const sql = `
    SELECT 
      document_id,
      user_id,
      title,
      mime_type,
      storage_path,
      byte_size,
      status,
      error_message,
      created_at,
      updated_at
    FROM documents
    WHERE document_id = ? AND user_id = ?
    LIMIT 1;
  `;

    const rows = await safeExecute(sql, [documentId, userId]);

    if (!rows || rows.length === 0) {
        throw new NotFoundError("Document not found");
    }

    const doc = rows[0];

    return {
        document_id: doc.document_id,
        title: doc.title,
        mime_type: doc.mime_type,
        byte_size: Number(doc.byte_size),
        status: doc.status,
        error_message: doc.error_message,
        created_at: doc.created_at,
        updated_at: doc.updated_at,
        user_id: doc.user_id,
        storage_path: doc.storage_path,
    };
};

/**
 * ============================================================================
 * TASK: T-24 - Get RAG Document Metadata Service
 * ============================================================================


/**
 * Verifies that a document exists and belongs to the given user.
 *
 * @param {Object} params
 * @param {number} params.documentId - ID of the document to check.
 * @param {number} params.userId - ID of the authenticated user.
 * @returns {Promise<Object>} The document row, including its storage_path.
 * @throws {NotFoundError} If the document is missing or owned by another user.
 */
export const assertOwnedDocument = async ({ documentId, userId }) => {
    // Filter by both IDs so ownership is enforced in the query itself
    const sql = `
    SELECT 
      document_id,
      user_id,
      title,
      mime_type,
      storage_path
    FROM documents
    WHERE document_id = ? AND user_id = ?
    LIMIT 1;
  `;

    const rows = await safeExecute(sql, [documentId, userId]);

    // Return 404 for both "not found" and "not yours" to avoid leaking existence
    if (!rows || rows.length === 0) {
        throw new NotFoundError("Document not found");
    }

    return rows[0];
};
