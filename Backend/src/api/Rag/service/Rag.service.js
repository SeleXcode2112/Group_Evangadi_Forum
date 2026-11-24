import { GoogleGenAI } from '@google/genai';
import { safeExecute } from '../../../../db/config.js';
import {
  BadRequestError,
  NotFoundError,
  ServiceUnavailableError,
} from '../../../utils/errors/index.js';
import { cosineSimilarity } from '../../question/service/question.service.js';

/**
 * Calculates cosine similarity between two numerical vectors.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number} Score between -1 and 1 (or 0 if invalid).
 */


/**
 * Generates an embedding vector for a search query using Gemini API.
 *
 * @param {string} text - Search text
 * @returns {Promise<number[]>} Embedding vector values
 */
export const embedSearchQuery = async (text) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ServiceUnavailableError('Gemini API key is not configured.');
  }

  const model = process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001';

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.embedContent({
      model,
      contents: text,
      config: { taskType: 'RETRIEVAL_QUERY' },
    });

    const values = response?.embeddings?.[0]?.values;
    if (!Array.isArray(values) || values.length === 0) {
      throw new Error('Gemini API returned an empty embedding vector.');
    }

    return values;
  } catch (error) {
    throw new ServiceUnavailableError(
      'AI embedding service is temporarily unavailable. Please try again.'
    );
  }
};

/**
 * Safely parses vector embedding data into an array of numbers.
 *
 * @param {any} embedding
 * @returns {number[]|null}
 */
const parseVector = (embedding) => {
  if (!embedding) return null;
  if (Array.isArray(embedding)) return embedding;

  if (typeof embedding === 'string') {
    try {
      const parsed = JSON.parse(embedding);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && Array.isArray(parsed.values)) return parsed.values;
    } catch {
      return null;
    }
  }

  if (typeof embedding === 'object' && Array.isArray(embedding.values)) {
    return embedding.values;
  }

  return null;
};

/**
 * Performs semantic vector search on text chunks inside a user-owned PDF document.
 * 
 * @param {Object} params
 * @param {number} params.documentId - The document ID to search within.
 * @param {number} params.userId - The ID of the authenticated user.
 * @param {string} params.query - The search query text.
 * @param {number} [params.k] - Maximum number of chunks to return.
 * @param {number} [params.threshold] - Minimum cosine similarity score threshold.
 * @returns {Promise<{ query: string, results: Array<{ chunkId: number, chunkIndex: number, score: number, excerpt: string }> }>}
 */
export const searchInDocumentService = async ({
  documentId,
  userId,
  query,
  k,
  threshold,
}) => {
  const kVal =
    k !== undefined && k !== null && !isNaN(parseInt(k, 10))
      ? parseInt(k, 10)
      : Number(process.env.RAG_SEARCH_K) || 5;

  const thresholdVal =
    threshold !== undefined && threshold !== null && !isNaN(Number(threshold))
      ? Number(threshold)
      : Number(process.env.RAG_SEARCH_THRESHOLD) || 0.7;

  // 1. Verify Ownership & Document Readiness
  const [document] = await safeExecute(
    `SELECT document_id, user_id, status
     FROM documents
     WHERE document_id = ? AND user_id = ?
     LIMIT 1`,
    [documentId, userId]
  );

  if (!document) {
    throw new NotFoundError('Document not found');
  }

  if (document.status !== 'ready') {
    throw new BadRequestError('Document is not ready for search yet');
  }

  // 2. Embed Search Query via Gemini API
  const queryVector = await embedSearchQuery(query);

  // 3. Fetch Chunks and Vector Embeddings for this Document
  const chunkRows = await safeExecute(
    `SELECT 
       dc.chunk_id,
       dc.chunk_index,
       dc.content,
       dcv.embedding
     FROM document_chunks dc
     JOIN document_chunk_vectors dcv ON dc.chunk_id = dcv.chunk_id
     WHERE dc.document_id = ? AND (dcv.status = 'ready' OR dcv.status IS NULL)`,
    [documentId]
  );

  if (!chunkRows || chunkRows.length === 0) {
    return {
      query,
      results: [],
    };
  }

  // 4. Calculate Cosine Similarity & 5. Filter by Threshold & Sort Descending
  const scoredChunks = [];

  for (const row of chunkRows) {
    const chunkVector = parseVector(row.embedding);
    if (!chunkVector) continue;

    const score = cosineSimilarity(queryVector, chunkVector);

    if (score >= thresholdVal) {
      scoredChunks.push({
        chunkId: row.chunk_id,
        chunkIndex: row.chunk_index,
        score: Number(score.toFixed(2)),
        excerpt: row.content,
        rawScore: score,  
      });
    }
  }

  // Sort descending by raw score and take top k
  scoredChunks.sort((a, b) => b.rawScore - a.rawScore);
  const results = scoredChunks.slice(0, kVal).map(({ rawScore, ...rest }) => rest);

  return {
    query,
    results,
  };
};
