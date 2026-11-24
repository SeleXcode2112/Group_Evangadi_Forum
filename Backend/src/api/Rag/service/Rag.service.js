import path from "path";
import { promises as fs } from "fs";
import { PDFParse } from "pdf-parse";
import { safeExecute } from "../../../../db/config.js";
import { NotFoundError, BadRequestError } from "../../../utils/errors/index.js";

const UPLOADS_ROOT = path.resolve(process.env.UPLOADS_DIR || "uploads");
const GEMINI_API_KEY = process.env.Gemini_API_KEY || process.env.GEMINI_API_KEY;
const GEMINI_EMBEDDING_MODEL =
  process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";

/**
 * ============================================================================
 * TASK: T-22 - PDF Text Extraction, Chunking & Gemini Embedding Helpers
 * ============================================================================
 */
async function extractPdfText(fileBuffer) {
  const parser = new PDFParse({ data: fileBuffer });
  try {
    const result = await parser.getText();
    return result?.text || "";
  } finally {
    await parser.destroy().catch(() => {});
  }
}

function chunkText(text, chunkSize = 1000, overlap = 150) {
  const cleaned = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];

  const safeChunkSize = Math.max(200, Number(chunkSize) || 1000);
  const safeOverlap = Math.min(
    Math.max(0, Number(overlap) || 0),
    safeChunkSize - 1
  );

  const chunks = [];
  let start = 0;

  while (start < cleaned.length) {
    const end = Math.min(start + safeChunkSize, cleaned.length);
    const slice = cleaned.slice(start, end).trim();
    if (slice) chunks.push(slice);
    if (end >= cleaned.length) break;
    start += safeChunkSize - safeOverlap;
  }

  return chunks;
}

async function embedTextChunk(text) {
  if (!GEMINI_API_KEY) {
    throw new Error("Gemini_API_KEY is not configured in .env");
  }

  const normalizedModel = GEMINI_EMBEDDING_MODEL.replace(/^models\//, "");
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    normalizedModel
  )}:embedContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: `models/${normalizedModel}`,
      content: {
        parts: [{ text }],
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini embedding failed (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const values = data?.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error("Empty embedding vector returned by Gemini.");
  }

  return values;
}

/**
 * ============================================================================
 * TASK: T-22 - List User RAG Documents Service
 * ============================================================================
 */
export const listDocumentsService = async ({ userId }) => {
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
    WHERE user_id = ?
    ORDER BY created_at DESC, document_id DESC;
  `;

  const rows = await safeExecute(sql, [userId]);
  return (rows || []).map((doc) => ({
    ...doc,
    byte_size: Number(doc.byte_size || 0),
  }));
};

/**
 * ============================================================================
 * TASK: T-22 - Upload RAG Document Service
 * ============================================================================
 */
export const uploadDocumentService = async ({ userId, file, title }) => {
  if (!file) {
    throw new BadRequestError("PDF file is required.");
  }

  await fs.mkdir(UPLOADS_ROOT, { recursive: true });

  const safeBaseName = path
    .basename(file.originalname, path.extname(file.originalname))
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 80);
  const storedFileName = `${Date.now()}-${userId}-${safeBaseName || "doc"}.pdf`;
  const absolutePath = path.resolve(UPLOADS_ROOT, storedFileName);

  if (file.buffer) {
    await fs.writeFile(absolutePath, file.buffer);
  } else if (file.path) {
    await fs.rename(file.path, absolutePath);
  }

  const resolvedTitle =
    (title && String(title).trim()) ||
    path.basename(file.originalname, path.extname(file.originalname));

  const insertSql = `
    INSERT INTO documents
      (user_id, title, mime_type, storage_path, byte_size, status, error_message)
    VALUES (?, ?, ?, ?, ?, 'PROCESSING', NULL);
  `;

  const result = await safeExecute(insertSql, [
    userId,
    resolvedTitle,
    file.mimetype || "application/pdf",
    storedFileName,
    Number(file.size || 0),
  ]);

  const insertId = result?.insertId;
  if (!insertId) {
    return {
      title: resolvedTitle,
      mime_type: file.mimetype || "application/pdf",
      storage_path: storedFileName,
      byte_size: Number(file.size || 0),
      status: "PROCESSING",
    };
  }

  return getDocumentMetaService({ documentId: insertId, userId });
};

/**
 * ============================================================================
 * TASK: T-22 - Process RAG Document Service (Extract, Chunk & Embed)
 * ============================================================================
 */
export const processDocumentService = async ({
  documentId,
  userId,
  chunkSize = 1000,
  overlap = 150,
}) => {
  const doc = await assertOwnedDocument({ documentId, userId });
  const absolutePath = path.resolve(UPLOADS_ROOT, doc.storage_path);

  if (!absolutePath.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new NotFoundError("Document file not found");
  }

  await safeExecute(
    `UPDATE documents SET status = 'PROCESSING', error_message = NULL WHERE document_id = ? AND user_id = ?`,
    [documentId, userId]
  );

  try {
    const fileBuffer = await fs.readFile(absolutePath);
    const extractedText = await extractPdfText(fileBuffer);
    const chunks = chunkText(extractedText, chunkSize, overlap);

    if (chunks.length === 0) {
      throw new Error("No extractable text found in PDF.");
    }

    await safeExecute(
      `DELETE dcv FROM document_chunk_vectors dcv
       INNER JOIN document_chunks dc ON dcv.chunk_id = dc.chunk_id
       WHERE dc.document_id = ?`,
      [documentId]
    );
    await safeExecute(`DELETE FROM document_chunks WHERE document_id = ?`, [
      documentId,
    ]);

    for (let i = 0; i < chunks.length; i++) {
      const content = chunks[i];
      const embedding = await embedTextChunk(content);

      const chunkInsertResult = await safeExecute(
        `INSERT INTO document_chunks (document_id, chunk_index, content) VALUES (?, ?, ?)`,
        [documentId, i, content]
      );

      const chunkId = chunkInsertResult?.insertId;
      if (!chunkId) {
        throw new Error(`Failed to retrieve inserted chunk_id for chunk ${i}`);
      }

      await safeExecute(
        `INSERT INTO document_chunk_vectors (chunk_id, source_text, embedding, status) VALUES (?, ?, ?, 'ready')`,
        [chunkId, content, JSON.stringify(embedding)]
      );
    }

    await safeExecute(
      `UPDATE documents SET status = 'READY', error_message = NULL WHERE document_id = ? AND user_id = ?`,
      [documentId, userId]
    );

    return {
      ...(await getDocumentMetaService({ documentId, userId })),
      chunks_count: chunks.length,
    };
  } catch (err) {
    await safeExecute(
      `UPDATE documents SET status = 'FAILED', error_message = ? WHERE document_id = ? AND user_id = ?`,
      [
        String(err.message || "Processing failed").slice(0, 500),
        documentId,
        userId,
      ]
    );
    throw err;
  }
};

/**
 * ============================================================================
 * TASK: T-22 - Delete RAG Document Service
 * ============================================================================
 */
export const deleteDocumentService = async ({ documentId, userId }) => {
  const doc = await assertOwnedDocument({ documentId, userId });
  const absolutePath = path.resolve(UPLOADS_ROOT, doc.storage_path);

  if (absolutePath.startsWith(UPLOADS_ROOT + path.sep)) {
    await fs.unlink(absolutePath).catch(() => {});
  }

  await safeExecute(
    `DELETE dcv FROM document_chunk_vectors dcv
     INNER JOIN document_chunks dc ON dcv.chunk_id = dc.chunk_id
     WHERE dc.document_id = ?`,
    [documentId]
  ).catch(() => {});

  await safeExecute(`DELETE FROM document_chunks WHERE document_id = ?`, [
    documentId,
  ]).catch(() => {});

  await safeExecute(
    `DELETE FROM documents WHERE document_id = ? AND user_id = ?`,
    [documentId, userId]
  );

  return { deleted: true, document_id: documentId };
};

/**
 * ============================================================================
 * TASK: T-24 - Get RAG Document Metadata Service
 * ============================================================================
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
 * TASK: T-24 - Assert Document Ownership Helper
 * ============================================================================
 */
export const assertOwnedDocument = async ({ documentId, userId }) => {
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

  if (!rows || rows.length === 0) {
    throw new NotFoundError("Document not found");
  }

  return rows[0];
};
