import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";

import {
    createQuestionController,
    deleteQuestionController,
    updateQuestionController,
    toggleQuestionLikeController,
    getQuestionLikeStatusController,
    toggleQuestionBookmarkController,
    getSavedQuestionsController,
    assessAnswerAgainstQuestionController,
    generateQuestionDraftCoachController,
    getQuestionsController,
    getSimilarQuestionsController,
    getSingleQuestionController,
    searchQuestionsSemanticController,
    summarizeThreadController,
} from "../controller/question.controller.js";

import {
    createQuestionValidation,
    deleteQuestionValidation,
    updateQuestionValidation,
    questionHashParamValidation,
    assessAnswerAgainstQuestionValidation,
    generateQuestionDraftCoachValidation,
    getQuestionsValidation,
    getSimilarQuestionsValidation,
    getSingleQuestionValidation,
    searchQuestionsSemanticValidation,
} from "../validations/question.validation.js";

const router = express.Router();

// All question routes require authentication.
router.use(authenticateUser);

// Create a question.
router.post("/", createQuestionValidation, createQuestionController);

// List questions.
router.get("/", getQuestionsValidation, getQuestionsController);

// Semantic search.
router.get(
    "/search",
    searchQuestionsSemanticValidation,
    searchQuestionsSemanticController,
);

// List saved/bookmarked questions for the current user (must be before /:questionHash).
router.get("/saved", getSavedQuestionsController);

// AI Question Draft Coach (T-17).
router.post(
    "/draft-coach",
    generateQuestionDraftCoachValidation,
    generateQuestionDraftCoachController,
);

// Get a single question.
router.get(
    "/:questionHash",
    getSingleQuestionValidation,
    getSingleQuestionController,
);

// Find similar questions.
router.get(
    "/:questionHash/similar",
    getSimilarQuestionsValidation,
    getSimilarQuestionsController,
);

/**
 * ============================================================================
 * TASK: T-18 - AI Answer Fit Evaluation
 * @route  POST /api/questions/:questionHash/answer-fit
 * @desc   Assesses whether a proposed answer fits and addresses the specified question
 * @access Protected (Requires valid JWT Bearer token via authenticateUser)
 *
 * Middleware Execution Chain:
 * 1. authenticateUser: Verifies incoming JWT and populates req.user.
 * 2. assessAnswerAgainstQuestionValidation: Validates :questionHash (16-char hex)
 *    and draft answerText/answerContent (min 20 chars).
 * 3. assessAnswerAgainstQuestionController: Fetches question context, queries Gemini AI,
 *    and sends HTTP 200 OK with fit level and coaching note.
 * ============================================================================
 */
router.post(
    "/:questionHash/answer-fit",
    assessAnswerAgainstQuestionValidation,
    assessAnswerAgainstQuestionController,
);

// Summarize discussion.
router.post(
    "/:questionHash/summarize",
    questionHashParamValidation,
    summarizeThreadController,
);

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Delete Question (Author Only)
 * @route  DELETE /api/questions/:questionHash
 * @desc   Permanently removes a question owned by the authenticated author
 * @access Protected (Author verified in service layer; non-authors receive 403)
 * ============================================================================
 */
router.delete(
    "/:questionHash",
    deleteQuestionValidation,
    deleteQuestionController,
);

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Edit & Update Question (Author Only)
 * @route  PUT /api/questions/:questionHash
 * @desc   Updates title and content of an existing question owned by the author
 * @access Protected (Author verified in service layer; non-authors receive 403)
 * ============================================================================
 */
router.put(
    "/:questionHash",
    updateQuestionValidation,
    updateQuestionController,
);

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Toggle Question Like (Open to All Auth Users)
 * @route  POST /api/questions/:questionHash/like
 * @desc   Atomically likes or unlikes a question for the current user
 * @access Protected (Any authenticated user)
 * ============================================================================
 */
router.post(
    "/:questionHash/like",
    questionHashParamValidation,
    toggleQuestionLikeController,
);

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Get Question Like Status & Count
 * @route  GET /api/questions/:questionHash/likes
 * @desc   Returns total likes count and whether current user liked the question
 * @access Protected (Used across pages to persist active red heart state)
 * ============================================================================
 */
router.get(
    "/:questionHash/likes",
    questionHashParamValidation,
    getQuestionLikeStatusController,
);

// Toggle bookmark on a question.
router.post(
    "/:questionHash/bookmark",
    questionHashParamValidation,
    toggleQuestionBookmarkController,
);

export default router;
