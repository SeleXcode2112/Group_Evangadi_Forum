import { apiClient } from "../core/api.client.js";

/**
 * ============================================================================
 * QUESTION SERVICE (FRONTEND)
 * ============================================================================
 * API client methods for Question and Answer interactions.
 * ============================================================================
 */

/**
 * Normalizes a question object from the backend into a consistent UI shape.
 */
export function normalizeQuestion(raw = {}) {
    const firstName =
        raw.author?.firstName ?? raw.firstName ?? raw.first_name ?? "";

    const lastName =
        raw.author?.lastName ?? raw.lastName ?? raw.last_name ?? "";

    const fullName =
        [firstName, lastName].filter(Boolean).join(" ").trim() ||
        raw.author?.name ||
        raw.username ||
        "Anonymous";

    const authorId = raw.author?.id ?? raw.userId ?? raw.user_id ?? null;

    // Preserve the author's profile picture URL.
    const avatar =
        raw.author?.avatar ??
        raw.avatar ??
        raw.avatarUrl ??
        raw.avatar_url ??
        null;

    // A question hash must be the 16-character hex string created by the backend.
    // If not present as questionHash, fall back to string id (e.g. In mocks)
    const rawHash = raw.questionHash ?? raw.question_hash ?? (typeof raw.id === "string" ? raw.id : null);
    const questionHash =
        typeof rawHash === "string" && rawHash.length > 0 ? rawHash : "";

    // Parse or generate tags
    let tags = [];
    if (Array.isArray(raw.tags)) {
        tags = raw.tags;
    } else if (typeof raw.tags === "string" && raw.tags.trim()) {
        tags = raw.tags
            .split(",")
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean);
    }
    if (tags.length === 0) {
        const text = `${raw.title || ""} ${raw.content || ""} ${raw.contentPreview || ""}`.toLowerCase();
        const techList = [
            "javascript",
            "react",
            "css",
            "html",
            "node",
            "express",
            "sql",
            "mysql",
            "python",
            "vite",
            "jwt",
            "api",
            "cors",
            "responsive-design",
            "webpack-5",
        ];
        tags = techList.filter((k) => text.includes(k)).slice(0, 4);
        if (tags.length === 0) tags = ["discussion"];
    }

    return {
        id: questionHash,
        questionHash,

        numericId:
            raw.numericId ??
            raw.questionId ??
            raw.question_id ??
            (typeof raw.id === "number" ? raw.id : null),

        title: raw.title ?? "",

        content: raw.content ?? raw.contentPreview ?? raw.description ?? "",

        createdAt: raw.createdAt ?? raw.created_at ?? null,
        updatedAt: raw.updatedAt ?? raw.updated_at ?? null,

        answerCount: Number(
            raw.answerCount ?? raw.answer_count ?? raw.repliesCount ?? 0,
        ),

        votes: Number(
            raw.votes ?? raw.likesCount ?? raw.likes_count ?? raw.score ?? 0,
        ),
        likesCount: Number(
            raw.likesCount ?? raw.likes_count ?? raw.votes ?? 0,
        ),
        views: Number(raw.views ?? 0),
        hasAcceptedAnswer: Boolean(
            raw.hasAcceptedAnswer ?? raw.has_accepted_answer,
        ),
        // Bookmark state and saved timestamp for study library
        isBookmarked: Boolean(raw.isBookmarked ?? raw.is_bookmarked),
        savedAt: raw.savedAt ?? raw.saved_at ?? null,
        tags,

        score: raw.score !== undefined ? Number(raw.score) : null,

        author: {
            id: authorId,
            firstName,
            lastName,
            fullName,
            username:
                raw.author?.username ??
                raw.username ??
                (firstName ? firstName.toLowerCase() : "user"),
            avatar,
            reputation: Number(raw.author?.reputation ?? raw.reputation ?? 1),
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

/**
 * Normalize answer data returned by the backend.
 */
function normalizeAnswer(ans = {}) {
    const firstName =
        ans.author?.firstName ?? ans.firstName ?? ans.first_name ?? "";

    const lastName =
        ans.author?.lastName ?? ans.lastName ?? ans.last_name ?? "";

    return {
        id: ans.id,
        content: ans.content,
        isAccepted: Boolean(ans.isAccepted ?? ans.is_accepted),
        createdAt: ans.createdAt ?? ans.created_at ?? null,
        updatedAt: ans.updatedAt ?? ans.updated_at ?? null,
        likesCount: Number(ans.likesCount ?? 0),
        dislikesCount: Number(ans.dislikesCount ?? 0),
        userLiked: Boolean(ans.userLiked),
        userDisliked: Boolean(ans.userDisliked),
        // Preserve follow-up comments attached to this answer
        comments: Array.isArray(ans.comments) ? ans.comments : [],

        author: {
            id:
                ans.author?.id ??
                ans.author_id ??
                ans.userId ??
                ans.user_id ??
                null,

            firstName,
            lastName,
            reputation: Number(ans.author?.reputation ?? ans.reputation ?? 0),

            fullName:
                [firstName, lastName].filter(Boolean).join(" ").trim() ||
                ans.author?.name ||
                "Community Member",

            avatar:
                ans.author?.avatar ??
                ans.avatar ??
                ans.avatarUrl ??
                ans.avatar_url ??
                null,
        },
    };
}

export const questionService = {
    /**
     * TASK: T-10 - List Questions
     */
    async getQuestions(filters = {}) {
        const {
            search,
            q,
            mine,
            page,
            limit = 100,
            sortBy,
            tab,
            noAnswers,
            noAcceptedAnswers,
            hasBounty,
            daysOld,
            tag,
        } = filters;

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

        if (sortBy) {
            params.sortBy = sortBy;
        }

        if (tab) {
            params.tab = tab;
        }

        if (noAnswers !== undefined) {
            params.noAnswers = noAnswers;
        }

        if (noAcceptedAnswers !== undefined) {
            params.noAcceptedAnswers = noAcceptedAnswers;
        }

        if (hasBounty !== undefined) {
            params.hasBounty = hasBounty;
        }

        if (daysOld !== undefined && daysOld !== null && daysOld !== "") {
            params.daysOld = daysOld;
        }

        if (tag) {
            params.tag = tag;
        }

        const response = await apiClient.get("/api/questions", {
            params,
        });

        return extractQuestions(response.data);
    },

    /**
     * Fetch all recent questions.
     */
    async getAllQuestions(limit = 100) {
        return this.getQuestions({ limit });
    },

    /**
     * Keyword search.
     */
    async searchByKeyword(query) {
        return this.getQuestions({ search: query });
    },

    /**
     * TASK: T-11 - AI Semantic Search
     * Finds conceptually related questions using AI vector similarity.
     */
    async searchQuestionsSemantic(query, k = 5, threshold = 0.75) {
        const response = await apiClient.get("/api/questions/search", {
            params: { query, k, threshold },
        });

        return extractQuestions(response.data);
    },

    /**
     * Alias for backward compatibility.
     */
    async searchSemantic(query) {
        return this.searchQuestionsSemantic(query);
    },

    /**
     * TASK: T-10 - Get Single Question Details
     */
    async getSingleQuestion(questionHash) {
        const response = await apiClient.get(`/api/questions/${questionHash}`);

        const data = response.data;

        return {
            success: data.success,
            message: data.message,
            question: normalizeQuestion(data.question),

            answers: (data.answers || []).map(normalizeAnswer),

            answersMeta: data.answersMeta || {
                limit: 100,
                total: (data.answers || []).length,
            },
        };
    },

    /**
     * TASK: T-11 - Find Similar Questions
     */
    async getSimilarQuestions(questionHash, k = 5, threshold = 0.75) {
        const response = await apiClient.get(
            `/api/questions/${questionHash}/similar`,
            {
                params: { k, threshold },
            },
        );

        return extractQuestions(response.data);
    },

    /**
     * TASK: T-18 - AI Answer Fit Assessment
     */
    async assessAnswerFit(questionHash, answerText) {
        const response = await apiClient.post(
            `/api/questions/${questionHash}/answer-fit`,
            { answerText },
        );

        return response.data.data;
    },

    /**
     * TASK: T-12 - Create Answer
     */
    async createAnswer({ questionId, content }) {
        const response = await apiClient.post("/api/answers", {
            questionId,
            content,
        });

        return response.data;
    },

    /**
     * Deletes a question (Question author only).
     */
    async deleteQuestion(questionHash) {
        const response = await apiClient.delete(
            `/api/questions/${questionHash}`,
        );

        return response.data;
    },

    /**
     * Deletes an answer (Answer author only).
     */
    async deleteAnswer(answerId) {
        const response = await apiClient.delete(`/api/answers/${answerId}`);

        return response.data;
    },

    /**
     * Updates a question (Author only).
     */
    async updateQuestion(questionHash, { title, content }) {
        const response = await apiClient.put(`/api/questions/${questionHash}`, {
            title,
            content,
        });

        return response.data;
    },

    /**
     * Toggles like on a question.
     */
    async likeQuestion(questionHash) {
        const response = await apiClient.post(
            `/api/questions/${questionHash}/like`,
        );

        return response.data;
    },

    /**
     * Gets like count and status for a question.
     */
    async getQuestionLikes(questionHash) {
        const response = await apiClient.get(
            `/api/questions/${questionHash}/likes`,
        );

        return response.data;
    },

    /**
     * Updates an answer (Author only).
     */
    async updateAnswer(answerId, { content }) {
        const response = await apiClient.put(`/api/answers/${answerId}`, {
            content,
        });

        return response.data;
    },

    /**
     * Toggles like on an answer.
     */
    async likeAnswer(answerId) {
        const response = await apiClient.post(`/api/answers/${answerId}/like`);

        return response.data;
    },

    /**
     * Toggles dislike on an answer (Anyone can dislike).
     * Endpoint: POST /api/answers/:answerId/dislike
     */
    async dislikeAnswer(answerId) {
        const response = await apiClient.post(`/api/answers/${answerId}/dislike`);

        return response.data;
    },

    /**
     * Gets like count and status for an answer.
     */
    async getAnswerLikes(answerId) {
        const response = await apiClient.get(`/api/answers/${answerId}/likes`);

        return response.data;
    },

    /**
     * Summarizes the entire discussion thread using Gemini AI.
     */
    async summarizeDiscussion(questionHash) {
        const response = await apiClient.post(
            `/api/questions/${questionHash}/summarize`,
        );

        return response.data?.data || response.data;
    },

    /**
     * Toggle mark as accepted solution for an answer (Question Author only).
     * Endpoint: POST /api/answers/:answerId/accept
     */
    async toggleAcceptedAnswer(answerId) {
        const response = await apiClient.post(`/api/answers/${answerId}/accept`);
        return response.data;
    },

    // Create a follow-up comment under an answer
    async createAnswerComment(answerId, { content }) {
        const response = await apiClient.post(`/api/answers/${answerId}/comments`, {
            content,
        });
        return response.data;
    },

    // Update a follow-up comment (comment author only)
    async updateAnswerComment(commentId, { content }) {
        const response = await apiClient.put(`/api/answers/comments/${commentId}`, {
            content,
        });
        return response.data;
    },

    // Delete a follow-up comment (comment author only)
    async deleteAnswerComment(commentId) {
        const response = await apiClient.delete(`/api/answers/comments/${commentId}`);
        return response.data;
    },

    // Toggle bookmark on a question for personal study library
    async toggleBookmark(questionHash) {
        const response = await apiClient.post(`/api/questions/${questionHash}/bookmark`);
        return response.data;
    },

    // Fetch all bookmarked questions for the current user
    async getSavedQuestions() {
        const response = await apiClient.get("/api/questions/saved");
        return extractQuestions(response.data);
    },
};

/**
 * TASK: Post Question
 */
export async function createQuestion({ title, content, tags }) {
    const response = await apiClient.post("/api/questions", {
        title,
        content,
        tags,
    });

    return response;
}

/**
 * TASK: AI Draft Coach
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
 */
export async function createAnswer({ questionId, content }) {
    const response = await apiClient.post("/api/answers", {
        questionId,
        content,
    });

    return response.data;
}

/**
 * Deletes a question (Author only).
 */
export async function deleteQuestion(questionHash) {
    const response = await apiClient.delete(`/api/questions/${questionHash}`);

    return response.data;
}

/**
 * Deletes an answer (Author only).
 */
export async function deleteAnswer(answerId) {
    const response = await apiClient.delete(`/api/answers/${answerId}`);

    return response.data;
}

/**
 * Updates a question (Author only).
 */
export async function updateQuestion(questionHash, { title, content }) {
    const response = await apiClient.put(`/api/questions/${questionHash}`, {
        title,
        content,
    });

    return response.data;
}

/**
 * Toggles like on a question.
 */
export async function likeQuestion(questionHash) {
    const response = await apiClient.post(
        `/api/questions/${questionHash}/like`,
    );

    return response.data;
}

/**
 * Gets like count and status for a question.
 */
export async function getQuestionLikes(questionHash) {
    const response = await apiClient.get(
        `/api/questions/${questionHash}/likes`,
    );

    return response.data;
}

/**
 * Updates an answer (Author only).
 */
export async function updateAnswer(answerId, { content }) {
    const response = await apiClient.put(`/api/answers/${answerId}`, {
        content,
    });

    return response.data;
}

/**
 * Toggles like on an answer.
 */
export async function likeAnswer(answerId) {
    const response = await apiClient.post(`/api/answers/${answerId}/like`);

    return response.data;
}

/**
 * Toggles dislike on an answer (Anyone can dislike).
 * Endpoint: POST /api/answers/:answerId/dislike
 */
export async function dislikeAnswer(answerId) {
    const response = await apiClient.post(`/api/answers/${answerId}/dislike`);

    return response.data;
}

/**
 * Gets like count and status for an answer.
 * Endpoint: GET /api/answers/:answerId/likes
 */
export async function getAnswerLikes(answerId) {
    const response = await apiClient.get(`/api/answers/${answerId}/likes`);

    return response.data;
}
