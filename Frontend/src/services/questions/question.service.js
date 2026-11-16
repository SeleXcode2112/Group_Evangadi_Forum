import { apiClient } from '../core/api.client.js';

/**
 * Normalizes a question object from the backend into a consistent UI shape.
 */
function normalizeQuestion(raw = {}) {
  const firstName =
    raw.author?.firstName ??
    raw.firstName ??
    raw.first_name ??
    '';
  const lastName =
    raw.author?.lastName ??
    raw.lastName ??
    raw.last_name ??
    '';
  const fullName =
    [firstName, lastName].filter(Boolean).join(' ').trim() ||
    raw.author?.name ||
    raw.username ||
    'Anonymous';

  const authorId =
    raw.author?.id ??
    raw.userId ??
    raw.user_id ??
    null;

  return {
    id: raw.questionHash ?? raw.question_hash ?? raw.id ?? raw.question_id,
    numericId: raw.questionId ?? raw.question_id ?? raw.id,
    title: raw.title ?? '',
    content: raw.content ?? raw.description ?? '',
    createdAt: raw.createdAt ?? raw.created_at ?? null,
    answerCount: Number(raw.answerCount ?? raw.answer_count ?? raw.repliesCount ?? 0),
    author: {
      id: authorId,
      firstName,
      lastName,
      fullName,
    },
  };
}

/**
 * Extracts and normalizes an array of questions from various API response shapes.
 */
function extractQuestions(payload) {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.questions)
      ? payload.questions
      : Array.isArray(payload?.data)
        ? payload.data
        : [];
  return list.map(normalizeQuestion);
}

export const questionService = {
  /**
   * Fetch all recent questions (up to 100).
   */
  async getAllQuestions(limit = 100) {
    const response = await apiClient.get('/api/questions', {
      params: { limit },
    });
    return extractQuestions(response.data);
  },

  /**
   * Keyword search across question titles and content (`?q=`).
   */
  async searchByKeyword(query) {
    const response = await apiClient.get('/api/questions', {
      params: { q: query },
    });
    return extractQuestions(response.data);
  },

  /**
   * AI semantic similarity search (`?semantic=`).
   */
  async searchSemantic(query) {
    const response = await apiClient.get('/api/questions/semantic', {
      params: { q: query },
    });
    return extractQuestions(response.data);
  },
};
