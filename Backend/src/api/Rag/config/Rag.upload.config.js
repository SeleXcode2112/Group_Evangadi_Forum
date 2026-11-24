import multer from "multer";
import { BadRequestError } from "../../../utils/errors/index.js";

const maxUploadMb = Number(process.env.RAG_MAX_UPLOAD_MB) || 15;
const maxFileSizeBytes = maxUploadMb * 1024 * 1024;

const storage = multer.memoryStorage();

function pdfFileFilter(_req, file, cb) {
  const isPdf =
    file.mimetype === "application/pdf" ||
    file.originalname.toLowerCase().endsWith(".pdf");

  if (!isPdf) {
    return cb(new BadRequestError("Accepted format: PDF only."));
  }

  return cb(null, true);
}

export const uploadPdf = multer({
  storage,
  fileFilter: pdfFileFilter,
  limits: {
    fileSize: maxFileSizeBytes,
  },
});
