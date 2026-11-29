import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";
import {
  createQuestionController,
  deleteQuestionController,
  updateQuestionController,
  toggleQuestionLikeController,
  getQuestionLikeStatusController,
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

/**
 * ============================================================================
 * QUESTION ROUTE DEFINITIONS
 * ============================================================================
 * All routes in this module are protected and require a valid Bearer token.
 *
 * Implemented Tasks:
 * - T-09 - Create Question & Auto-Embed (POST /api/questions)
 * - T-10: List Questions (GET /api/questions)
 * - T-11: Semantic Search Questions (GET /api/questions/search)
 * - T-17: AI Question Draft Coach (POST /api/questions/draft-coach)
 * - T-10: Get Single Question Details (GET /api/questions/:questionHash)
 * - T-11: Find Similar Questions (GET /api/questions/:questionHash/similar)
 * - T-18: AI Answer Fit Evaluation (POST /api/questions/:questionHash/answer-fit)
 *
 * NOTE ON ROUTE PRECEDENCE IN EXPRESS:
 * Specific endpoints (`/search` and `/draft-coach`) are defined BEFORE generic
 * parameter paths (`/:questionHash`) so they are not treated as hash parameters.
 * ============================================================================
 */

// Protect every question route with authentication
router.use(authenticateUser);

/**
 * * ============================================================================
 * TASK: T-09 - Create Question & Auto-Embed
 *@route POST /api/questions
 *@desc Post a new question
 *@access Protected
 */
router.post(
    "/", 
    createQuestionValidation, 
    createQuestionController
);
/**
 * ============================================================================
 * TASK: T-10 - List Questions
 * @route  GET /api/questions
 * @desc   List newest questions with optional keyword search and "mine" filter
 * @access Protected
 * ============================================================================
 */
router.get("/", getQuestionsValidation, getQuestionsController);

/**
 * ============================================================================
 * TASK: T-11 - Semantic Search Questions
 * @route  GET /api/questions/search
 * @desc   Find conceptually related questions using AI vector cosine similarity
 * @access Protected
 * ============================================================================
 */
router.get(
  "/search",
  searchQuestionsSemanticValidation,
  searchQuestionsSemanticController
);

/**
 * ============================================================================
 * TASK: T-17 - AI Question Draft Coach
 * @route  POST /api/questions/draft-coach
 * @desc   Provides real-time AI feedback and constructive tips on question drafts
 * @access Protected
 * ============================================================================
 */
router.post(
  "/draft-coach",
  generateQuestionDraftCoachValidation,
  generateQuestionDraftCoachController
);

/**
 * ============================================================================
 * TASK: T-10 - Get Single Question Details
 * @route  GET /api/questions/:questionHash
 * @desc   Fetch question details and all related community answers
 * @access Protected
 * ============================================================================
 */
router.get(
  "/:questionHash",
  getSingleQuestionValidation,
  getSingleQuestionController
);

/**
 * ============================================================================
 * TASK: T-11 - Find Similar Questions
 * @route  GET /api/questions/:questionHash/similar
 * @desc   Recommend related questions based on an existing question's vector embedding
 * @access Protected
 * ============================================================================
 */
router.get(
  "/:questionHash/similar",
  getSimilarQuestionsValidation,
  getSimilarQuestionsController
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
  assessAnswerAgainstQuestionController
);

/**
 * ============================================================================
 * AI Thread Summarizer / TL;DR
 * @route  POST /api/questions/:questionHash/summarize
 * @desc   Summarizes discussion with Gemini (core problem, solution & takeaways)
 * @access Protected
 * ============================================================================
 */
router.post(
  "/:questionHash/summarize",
  questionHashParamValidation,
  summarizeThreadController
);

/**
 * ============================================================================
 * TASK: Delete Question
 * @route  DELETE /api/questions/:questionHash
 * @desc   Deletes question and cascade-deletes all community answers & embeddings
 * @access Protected (Question author only)
 * ============================================================================
 */
router.delete(
  "/:questionHash",
  deleteQuestionValidation,
  deleteQuestionController
);

/**
 * ============================================================================
 * TASK: Update Question (Author Only)
 * @route  PUT /api/questions/:questionHash
 * ============================================================================
 */
router.put(
  "/:questionHash",
  updateQuestionValidation,
  updateQuestionController
);

/**
 * ============================================================================
 * TASK: Toggle Question Like (Anyone can like)
 * @route  POST /api/questions/:questionHash/like
 * ============================================================================
 */
router.post(
  "/:questionHash/like",
  questionHashParamValidation,
  toggleQuestionLikeController
);

/**
 * ============================================================================
 * TASK: Get Question Like Status & Count
 * @route  GET /api/questions/:questionHash/likes
 * ============================================================================
 */
router.get(
  "/:questionHash/likes",
  questionHashParamValidation,
  getQuestionLikeStatusController
);

export default router;
