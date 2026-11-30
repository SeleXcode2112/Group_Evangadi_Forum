
import { apiClient } from "../core/api.client.js";

/**
 * ============================================================================
 * QUESTION SERVICE (FRONTEND)
 * ============================================================================
 * API client methods for Question and Answer interactions:
 * - Task T-10: getQuestions / getAllQuestions (GET /api/questions)
 * - Task T-10: getSingleQuestion (GET /api/questions/:questionHash)
 * - Task T-11: getSimilarQuestions (GET /api/questions/:questionHash/similar)
 * - Task T-11: searchQuestionsSemantic / searchSemantic (GET /api/questions/search)
 * - Task T-18: assessAnswerFit (POST /api/questions/:questionHash/answer-fit)
 * ============================================================================
 */

/**
 * Normalizes a question object from the backend into a consistent UI shape.
 */
export function normalizeQuestion(raw = {}) {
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

  const questionHash =
    raw.questionHash ??
    raw.question_hash ??
    raw.id ??
    raw.question_id ??
    '';

  return {
    id: questionHash,
    questionHash: questionHash,
    numericId:
      raw.numericId ??
      raw.questionId ??
      raw.question_id ??
      (typeof raw.id === 'number' ? raw.id : null),
    title: raw.title ?? '',
    content: raw.content ?? raw.contentPreview ?? raw.description ?? '',
    createdAt: raw.createdAt ?? raw.created_at ?? null,
    updatedAt: raw.updatedAt ?? raw.updated_at ?? null,
    answerCount: Number(
      raw.answerCount ?? raw.answer_count ?? raw.repliesCount ?? 0
    ),
    score: raw.score !== undefined ? Number(raw.score) : null,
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
export function extractQuestions(payload) {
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
   * TASK: T-10 - List Questions
   * Fetch questions with optional filters (search keyword, mine, page, limit).
   * Endpoint: GET /api/questions
   */
  async getQuestions(filters = {}) {
    const { search, q, mine, page, limit = 100 } = filters;
    const params = { limit };

    const searchTerm = search ?? q;
    if (searchTerm) {
      params.search = searchTerm;
      params.q = searchTerm;
    }
    if (mine !== undefined) {
      params.mine = mine;
    }
    if (page !== undefined) {
      params.page = page;
    }

    const response = await apiClient.get('/api/questions', { params });
    return extractQuestions(response.data);
  },

  /**
   * Fetch all recent questions (up to 100).
   * Used on initial Dashboard mount.
   */
  async getAllQuestions(limit = 100) {
    return this.getQuestions({ limit });
  },

  /**
   * Keyword search across question titles and content (`?q=` / `?search=`).
   */
  async searchByKeyword(query) {
    return this.getQuestions({ search: query });
  },

  /**
   * TASK: T-11 - AI Semantic Search
   * Finds conceptually related questions using AI vector cosine similarity.
   * Endpoint: GET /api/questions/search
   */
  async searchQuestionsSemantic(query, k = 5, threshold = 0.6) {
    const response = await apiClient.get('/api/questions/search', {
      params: { query, k, threshold },
    });
    return extractQuestions(response.data);
  },

  /**
   * Alias for backward compatibility with Navbar / URL query integration.
   */
  async searchSemantic(query) {
    return this.searchQuestionsSemantic(query);
  },

  /**
   * TASK: T-10 - Get Single Question Details
   * Fetches full question details and all related community answers.
   * Endpoint: GET /api/questions/:questionHash
   */
  async getSingleQuestion(questionHash) {
    const response = await apiClient.get(`/api/questions/${questionHash}`);
    const data = response.data;

    return {
      success: data.success,
      message: data.message,
      question: normalizeQuestion(data.question),
      answers: (data.answers || []).map((ans) => ({
        id: ans.id,
        content: ans.content,
        createdAt: ans.createdAt || ans.created_at,
        updatedAt: ans.updatedAt || ans.updated_at,
        likesCount: Number(ans.likesCount ?? 0),
        dislikesCount: Number(ans.dislikesCount ?? 0),
        userLiked: Boolean(ans.userLiked),
        userDisliked: Boolean(ans.userDisliked),
        author: {
          id: ans.author?.id ?? ans.author_id ?? ans.userId,
          firstName: ans.author?.firstName ?? ans.first_name ?? '',
          lastName: ans.author?.lastName ?? ans.last_name ?? '',
          fullName:
            [ans.author?.firstName ?? ans.first_name, ans.author?.lastName ?? ans.last_name]
              .filter(Boolean)
              .join(' ')
              .trim() || 'Community Member',
        },
      })),
      answersMeta: data.answersMeta || { limit: 100, total: (data.answers || []).length },
    };
  },

  /**
   * TASK: T-11 - Find Similar Questions
   * Recommends related questions based on an existing question's vector embedding.
   * Endpoint: GET /api/questions/:questionHash/similar
   */
  async getSimilarQuestions(questionHash, k = 5, threshold = 0.75) {
    const response = await apiClient.get(`/api/questions/${questionHash}/similar`, {
      params: { k, threshold },
    });
    return extractQuestions(response.data);
  },

  /**
   * ==========================================================================
   * TASK: T-18 - AI Answer Fit Assessment (Frontend Service Method)
   * ==========================================================================
   * Sends the user's draft answer to the backend AI evaluation endpoint
   * before submission to assess its relevance against the question.
   *
   * @param {string} questionHash - 16-character hexadecimal question identifier
   * @param {string} answerText - The draft answer text written in the textarea
   * @returns {Promise<{ level: string, note: string }>} - Evaluated fit level and advice note
   *
   * Communication Details:
   * - Endpoint: POST /api/questions/:questionHash/answer-fit
   * - Header: Injects Authorization Bearer token via apiClient request interceptor.
   * - Payload: { answerText }
   * - Unwraps response.data.data ({ level, note }) for direct consumption by React component.
   */
  async assessAnswerFit(questionHash, answerText) {
    // Perform HTTP POST request to backend with the draft answer text in JSON payload
    const response = await apiClient.post(
      `/api/questions/${questionHash}/answer-fit`,
      { answerText }
    );
    // Return the inner 'data' property which contains { level, note }
    return response.data.data;
  },

  /**
   * TASK: T-12 - Create Answer
   * Posts an answer to a question.
   * Endpoint: POST /api/answers
   * @param {Object} payload - { questionId, content }
   */
  async createAnswer({ questionId, content }) {
    const response = await apiClient.post('/api/answers', {
      questionId,
      content,
    });
    return response.data;
  },

  /**
   * Deletes a question (Question author only)
   * Endpoint: DELETE /api/questions/:questionHash
   * @param {string} questionHash
   */
  async deleteQuestion(questionHash) {
    const response = await apiClient.delete(`/api/questions/${questionHash}`);
    return response.data;
  },

  /**
   * Deletes an answer (Answer author only)
   * Endpoint: DELETE /api/answers/:answerId
   * @param {number} answerId
   */
  async deleteAnswer(answerId) {
    const response = await apiClient.delete(`/api/answers/${answerId}`);
    return response.data;
  },

  /**
   * Updates a question (Author only)
   * Endpoint: PUT /api/questions/:questionHash
   */
  async updateQuestion(questionHash, { title, content }) {
    const response = await apiClient.put(`/api/questions/${questionHash}`, { title, content });
    return response.data;
  },

  /**
   * Toggles like on a question (Anyone can like)
   * Endpoint: POST /api/questions/:questionHash/like
   */
  async likeQuestion(questionHash) {
    const response = await apiClient.post(`/api/questions/${questionHash}/like`);
    return response.data;
  },

  /**
   * Gets like count and status for a question
   * Endpoint: GET /api/questions/:questionHash/likes
   */
  async getQuestionLikes(questionHash) {
    const response = await apiClient.get(`/api/questions/${questionHash}/likes`);
    return response.data;
  },

  /**
   * Updates an answer (Author only)
   * Endpoint: PUT /api/answers/:answerId
   */
  async updateAnswer(answerId, { content }) {
    const response = await apiClient.put(`/api/answers/${answerId}`, { content });
    return response.data;
  },

  /**
   * Toggles like on an answer (Anyone can like)
   * Endpoint: POST /api/answers/:answerId/like
   */
  async likeAnswer(answerId) {
    const response = await apiClient.post(`/api/answers/${answerId}/like`);
    return response.data;
  },

  /**
   * Toggles dislike on an answer (Anyone can dislike)
   * Endpoint: POST /api/answers/:answerId/dislike
   */
  async dislikeAnswer(answerId) {
    const response = await apiClient.post(`/api/answers/${answerId}/dislike`);
    return response.data;
  },

  /**
   * Gets like count and status for an answer
   * Endpoint: GET /api/answers/:answerId/likes
   */
  async getAnswerLikes(answerId) {
    const response = await apiClient.get(`/api/answers/${answerId}/likes`);
    return response.data;
  },
};

/**
 * TASK: Post Question
 * Creates a new question.
 * Endpoint: POST /api/questions
 */
export async function createQuestion({ title, content }) {
  const response = await apiClient.post("/api/questions", {
    title,
    content,
  });

  return response;
}

/**
 * TASK: AI Draft Coach
 * Generates AI feedback and suggestions for a question draft.
 * Endpoint: POST /api/questions/draft-coach
 */
export async function generateQuestionDraftCoach({ title, content }) {
  return apiClient.post(
    "/api/questions/draft-coach",
    {
      title,
      content,
    },
    {
      timeout: 75000,
    },
  );
}

/**
 * TASK: T-12 - Create Answer
 * Posts an answer to a question.
 * Endpoint: POST /api/answers
 */
export async function createAnswer({ questionId, content }) {
  const response = await apiClient.post("/api/answers", {
    questionId,
    content,
  });

  return response.data;
}

/**
 * Deletes a question (Author only)
 * Endpoint: DELETE /api/questions/:questionHash
 */
export async function deleteQuestion(questionHash) {
  const response = await apiClient.delete(`/api/questions/${questionHash}`);
  return response.data;
}

/**
 * Deletes an answer (Author only)
 * Endpoint: DELETE /api/answers/:answerId
 */
export async function deleteAnswer(answerId) {
  const response = await apiClient.delete(`/api/answers/${answerId}`);
  return response.data;
}

/**
 * Updates a question (Author only)
 * Endpoint: PUT /api/questions/:questionHash
 */
export async function updateQuestion(questionHash, { title, content }) {
  const response = await apiClient.put(`/api/questions/${questionHash}`, { title, content });
  return response.data;
}

/**
 * Toggles like on a question (Anyone can like)
 * Endpoint: POST /api/questions/:questionHash/like
 */
export async function likeQuestion(questionHash) {
  const response = await apiClient.post(`/api/questions/${questionHash}/like`);
  return response.data;
}

/**
 * Gets like count and status for a question
 * Endpoint: GET /api/questions/:questionHash/likes
 */
export async function getQuestionLikes(questionHash) {
  const response = await apiClient.get(`/api/questions/${questionHash}/likes`);
  return response.data;
}

/**
 * Updates an answer (Author only)
 * Endpoint: PUT /api/answers/:answerId
 */
export async function updateAnswer(answerId, { content }) {
  const response = await apiClient.put(`/api/answers/${answerId}`, { content });
  return response.data;
}

/**
 * Toggles like on an answer (Anyone can like)
 * Endpoint: POST /api/answers/:answerId/like
 */
export async function likeAnswer(answerId) {
  const response = await apiClient.post(`/api/answers/${answerId}/like`);
  return response.data;
}

/**
 * Toggles dislike on an answer (Anyone can dislike)
 * Endpoint: POST /api/answers/:answerId/dislike
 */
export async function dislikeAnswer(answerId) {
  const response = await apiClient.post(`/api/answers/${answerId}/dislike`);
  return response.data;
}

/**
 * Gets like count and status for an answer
 * Endpoint: GET /api/answers/:answerId/likes
 */
export async function getAnswerLikes(answerId) {
  const response = await apiClient.get(`/api/answers/${answerId}/likes`);
  return response.data;
}
