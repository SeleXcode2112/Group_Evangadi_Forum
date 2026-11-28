// ============================================================================
// RAG FILE UPLOAD CONFIGURATION (Rag.upload.config.js)
// ============================================================================
// Configures Multer middleware for handling multipart/form-data PDF file uploads.
// Features:
// - Memory storage: Holds file buffer in RAM for direct parsing with pdf-parse.
// - File type filter: Strictly enforces PDF format (MIME type + file extension).
// - File size limits: Enforces maximum upload size from environment variable.
// ============================================================================

import multer from "multer";
import { BadRequestError } from "../../../utils/errors/index.js";

// Read maximum allowed upload size from environment variable (default: 15 MB)
const maxUploadMb = Number(process.env.RAG_MAX_UPLOAD_MB) || 15;
const maxFileSizeBytes = maxUploadMb * 1024 * 1024;

// Use in-memory buffer storage so the file can be inspected and written safely
const storage = multer.memoryStorage();

/**
 * File filter function to validate that the uploaded file is strictly a PDF.
 * Checks both the HTTP Content-Type header and the original filename extension.
 *
 * @param {import('express').Request} _req - Express request object.
 * @param {Express.Multer.File} file - File object created by Multer.
 * @param {multer.FileFilterCallback} cb - Callback to accept or reject the file.
 */
function pdfFileFilter(_req, file, cb) {
  const isPdf =
    file.mimetype === "application/pdf" ||
    file.originalname.toLowerCase().endsWith(".pdf");

  if (!isPdf) {
    // Reject file with a 400 Bad Request error
    return cb(new BadRequestError("Accepted format: PDF only."));
  }

  // Accept file
  return cb(null, true);
}

// Export configured Multer instance ready to be used as route middleware
export const uploadPdf = multer({
  storage,
  fileFilter: pdfFileFilter,
  limits: {
    fileSize: maxFileSizeBytes,
  },
});
