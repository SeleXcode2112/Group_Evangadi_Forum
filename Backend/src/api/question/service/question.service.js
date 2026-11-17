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
export const getSimilarQuestionsService = async ({
  questionHash,
  k,
  threshold,
}) => {
  const kVal = k ?? (Number(process.env.RECOMMEND_K) || 5);
  const thresholdVal =
    threshold ?? (Number(process.env.RECOMMEND_THRESHOLD) || 0.75);

  // 1. Find source question and its vector embedding
  const [source] = await safeExecute(
    `SELECT q.question_id, qv.embedding
     FROM questions q
     LEFT JOIN question_vectors qv ON q.question_id = qv.question_id
     WHERE q.question_hash = ? LIMIT 1`,
    [questionHash],
  );
  if (!source || source.length === 0)
    throw new NotFoundError("Question not found");

  const srcVec = source.embedding;
  if (!srcVec || srcVec.length === 0)
    throw new NotFoundError("Vector embedding not found for this question");

  // 2. Fetch all other ready vectors (excluding source)
  const others = await safeExecute(
    `SELECT question_id, embedding FROM question_vectors
     WHERE question_id != ? AND (status = 'ready' OR status IS NULL)`,
    [source.question_id],
  );

  // 3-4. Score each → filter by threshold → sort descending → take top k
  const scored = others
    .filter((r) => r.embedding?.length)
    .map((r) => ({ id: r.question_id, score: cosineSimilarity(srcVec, r.embedding), }))
    .filter((r) => r.score >= thresholdVal)
    .sort((a, b) => b.score - a.score)
    .slice(0, kVal);

  const meta = {
    total: scored.length,
    k: kVal,
    threshold: thresholdVal,
    query: null,
    questionHash,
  };

  if (!scored.length) return { data: [], meta };

  // 5. Hydrate: fetch full question details for the matched IDs
  const ids = scored.map((scorer) => scorer.id);
  const placeholders = ids.map(() => "?").join(", ");

  const rows = await safeExecute(
    `SELECT q.question_id,
          q.question_hash,
          q.title,
          q.content,
          q.created_at,
          q.updated_at,
          u.user_id AS author_id, 
          u.first_name,
          u.last_name,
          COUNT(a.answer_id) AS answer_count
     FROM questions q
     JOIN users u        ON q.user_id = u.user_id
     LEFT JOIN answers a ON q.question_id = a.question_id
     WHERE q.question_id IN (${placeholders})
     GROUP BY q.question_id, u.user_id`,
    ids,
  );

  // Build lookup so we can merge details with scores in the right order
  const lookup = Object.fromEntries(rows.map((r) => [r.question_id, r]));

  const data = scored
    .map(({ id, score }) => {
      const r = lookup[id];
      if (!r) return null;
      return {
        id: r.question_id,
        questionHash: r.question_hash,
        title: r.title,
        content: r.content,
        answerCount: Number(r.answer_count) || 0,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        author: {
          id: r.author_id,
          firstName: r.first_name,
          lastName: r.last_name,
        },
        score: Number(score.toFixed(3)),
      };
    })
    .filter(Boolean);

 return {
   data,
   meta: {
     total: data.length,
     k: kVal,
     threshold: thresholdVal,
     query: null,
     questionHash,
   },
 };
};
