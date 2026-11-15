import { safeExecute } from "../../../../db/config.js";
import { NotFoundError } from "../../../utils/errors/index.js";

/**
 * Calculates the cosine similarity between two numerical vectors.
 *
 * @param {number[]} vecA
 * @param {number[]} vecB
 * @returns {number} Cosine similarity score between -1 and 1 (or 0 if invalid).
 */
export const cosineSimilarity = (vecA, vecB) => {
  if (
    !Array.isArray(vecA) ||
    !Array.isArray(vecB) ||
    vecA.length === 0 ||
    vecA.length !== vecB.length
  ) {
    return 0;
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (!normA || !normB) return 0;
  const similarity = dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(-1, Math.min(1, similarity));
};


/**
 * Finds questions similar to the one identified by questionHash.
 *
 * @param {Object} params
 * @param {string} params.questionHash - 16-char hex hash of the source question.
 * @param {number} [params.k] - Max results to return (default from .env or 5).
 * @param {number} [params.threshold] - Min cosine similarity (default from .env or 0.75).
 */

export const getSimilarQuestionsService = async ({ questionHash, k, threshold }) => {




  
}