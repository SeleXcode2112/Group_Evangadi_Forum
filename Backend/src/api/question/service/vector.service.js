/**
 * Vector service for generating text embeddings and supporting semantic search.
 *
 * Uses Google Gemini embedding models to translate question text into dense vectors.
 * Applies asymmetric retrieval task types:
 * - RETRIEVAL_DOCUMENT when vectorizing questions for storage.
 * - RETRIEVAL_QUERY when vectorizing incoming search queries.
 *
 * If embedding generation encounters API errors, question creation still succeeds
 * while the vector record is tracked with a failed status for subsequent retry.
 *
 * Future improvement: Store embeddings in a dedicated vector index (such as pgvector) for sub-millisecond similarity queries at scale.
 */

import { GoogleGenAI } from "@google/genai";
import { safeExecute } from "../../../../db/config.js";

const GEMINI_EMBEDDING_MODEL =
  process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const RECOMMEND_THRESOLD = Number(process.env.RECOMMEND_THRESOLD || 0.75);
const RECOMMEND_K = Number(process.env.RECOMMEND_K || 5);

if (!GEMINI_API_KEY) {
  throw new Error(`Gemini_API_KEY enviroment variable required`);
}

const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

function normalizeWhitespace(value) {
  return value.replace(/\s+/g, " ").trim();
}

export function normalizeQuestionText({ title, content } = {}) {
  const combined = [title, content].filter(Boolean).join(" ");
  return normalizeWhitespace(
    `${combined || ""}`.normalize("NFKC").toLowerCase(),
  );
}

export async function generateQuestionEmbedding(sourceText, options = {}) {
  const { taskType = "RETRIEVAL_DOCUMENT", questionId = null } = options;

  try {
    // Validate input
    if (!sourceText || typeof sourceText !== "string") {
      throw new Error("Source text must be a non-empty string.");
    }

    // Request embedding from Gemini
    const response = await ai.models.embedContent({
      model: GEMINI_EMBEDDING_MODEL,
      contents: sourceText,
      config: {
        taskType,
        outputDimensionality: 768,
      },
    });

    // Extract embedding values
    const values = response?.embeddings?.[0]?.values;

    // Check whether embedding exists
    if (!Array.isArray(values) || values.length === 0) {
      throw new Error(
        "Gemini embedding response does not contain valid values.",
      );
    }

    // Validate every vector element
    const isValid = values.every(
      (value) => typeof value === "number" && Number.isFinite(value),
    );

    if (!isValid) {
      throw new Error("Embedding must contain only valid numbers.");
    }

    // Debug information
    console.log("Question ID:", questionId);
    console.log("Embedding dimensions:", values.length);
    console.log("First five values:", values.slice(0, 5));

    return {
      embedding: values,
    };
  } catch (error) {
    console.error("Question embedding generation failed:", error.message);
    throw error;
  }
}

/**
 * @param {number|string} payload.questionId - The ID of the question.
 * @param {string} payload.sourceText - The normalized source text used for embedding.
 * @param {Array<number>} payload.embedding - The full-dimensional embedding vector from Gemini.
 * @param {string} [payload.status='ready'] - The status of the vector (e.g., 'ready', 'failed').
 * @returns {Promise<void>}
 */

export async function storeQuestionVector({
  questionId,
  sourceText,
  embedding = [],
  status = "ready",
}) {
  // Handle empty embeddings for failed status
  if (status === "failed" || !embedding || embedding.length === 0) {
    const sql = `
      INSERT INTO question_vectors (question_id, source_text, embedding, status)
      VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        source_text = VALUES(source_text),
        embedding = VALUES(embedding),
        status = VALUES(status),
        updated_at = CURRENT_TIMESTAMP
    `;

    await safeExecute(sql, [
      questionId,
      sourceText,
      JSON.stringify([]),
      "failed",
    ]);

    return;
  }

  // Validate embedding before storage
  validateEmbedding(embedding);

  // Store embedding as JSON string using JSON.stringify()
  const embeddingJson = JSON.stringify(embedding);

  // Implement MySQL INSERT ... ON DUPLICATE KEY UPDATE for upsert
  const sql = `
  INSERT INTO question_vectors (question_id, source_text, embedding, status)
  VALUES (?, ?, ?, ?)
  ON DUPLICATE KEY UPDATE
    source_text = VALUES(source_text),
    embedding = VALUES(embedding),
    status = VALUES(status),
    updated_at = CURRENT_TIMESTAMP
`;

  try {
    await safeExecute(sql, [questionId, sourceText, embeddingJson, status]);
  } catch (error) {
    console.error("=== MYSQL UPSERT ERROR ===");
    console.error("Operation: storeQuestionVector");
    console.error(`Question ID: ${questionId}`);
    console.error(`Embedding length: ${embedding.length}`);
    console.error(`Status: ${status}`);
    console.error("SQL:", sql.trim().replace(/\s+/g, " "));
    console.error(`Error: `, error);
    console.error(`=============================`);
    throw error;
  }
}

function validateEmbedding(embedding) {
  if (!Array.isArray(embedding)) {
    throw new Error("Embedding must be an array");
  }

  if (embedding.length === 0) {
    throw new Error("Embedding cannot be empty");
  }

  // Every value must be a finite number
  const isValid = embedding.every(
    (v) => typeof v === "number" && Number.isFinite(v),
  );

  if (!isValid) {
    throw new Error("Embedding must contain only valid numbers");
  }

  return true;
}
