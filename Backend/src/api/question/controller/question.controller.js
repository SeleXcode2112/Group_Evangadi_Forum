import { StatusCodes } from "http-status-codes";
import {
  createQuestionWithVectorService,
  deleteQuestionService,
  updateQuestionService,
  toggleQuestionLikeService,
  getQuestionLikeStatusService,
  toggleQuestionBookmarkService,
  getSavedQuestionsService,
  getQuestionsService,
  getSimilarQuestionsService,
  getSingleQuestionService,
  listQuestionsService,
  parseListQuestionsQuery,
  searchQuestionsSemanticService,
} from "../service/question.service.js";
import {
  assessAnswerAgainstQuestionService,
  generateQuestionDraftCoachService,
  summarizeThreadService,
} from "../service/geminiTextCoach.service.js";

/**
 * ============================================================================
 * QUESTION CONTROLLER LAYER
 * ============================================================================
 * Express controllers responsible for parsing incoming HTTP requests, delegating
 * to the appropriate service functions, and returning standardized JSON responses.
 *
 * Implemented Tasks:
 * - T-09 - Create Question & Auto-Embed (POST /api/questions)
 * - T-10: List Questions (GET /api/questions)
 * - T-10: Get Single Question Details (GET /api/questions/:questionHash)
 * - T-11: Find Similar Questions (GET /api/questions/:questionHash/similar)
 * - T-11: Semantic Search Questions (GET /api/questions/search)
 * - T-17: AI Question Draft Coach (POST /api/questions/draft-coach)
 * - T-18: AI Answer Fit Evaluation (POST /api/questions/:questionHash/answer-fit)
 * ============================================================================
 */

// ============================================================================
// TASK: T-09 - Create Question & Auto-Embed
// Endpoint: POST /api/questions
// ============================================================================
export const createQuestionController = async (req, res, next) => {
  try {
    const { title, content } = req.body;
    const result = await createQuestionWithVectorService({
      userId: req.user.id,
      title,
      content,
    });
    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Question posted successfully.",
      data: result.question,
    });
  } catch (error) {
    next(error);
  }
};



//  ============================================================================
// TASK: T-10 - List Questions Controller
// Endpoint: GET /api/questions
// ============================================================================
export const listQuestionsController = async (req, res, next) => {
  try {
    const { keyword, mine, page, limit, startDate, endDate } =
      parseListQuestionsQuery(req.query);

    const result = await listQuestionsService({
      keyword,
      mine,
      startDate,
      endDate,
      userId: req.user?.id,
      page,
      limit,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Questions fetched successfully.",
      data: result.data,
      questions: result.questions,
      meta: result.meta,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

// Alias getQuestionsController as specified in task T-10 instructions
export const getQuestionsController = listQuestionsController;

// ============================================================================
// TASK: T-10 - Get Single Question Details Controller
// Endpoint: GET /api/questions/:questionHash
// ============================================================================
export const getSingleQuestionController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;

    const result = await getSingleQuestionService({
      questionHash,
      userId: req.user?.id,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Question fetched successfully",
      question: result.question,
      answers: result.answers,
      answersMeta: result.answersMeta,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================================
// TASK: T-11 - Find Similar Questions Controller
// Endpoint: GET /api/questions/:questionHash/similar
// ============================================================================
export const getSimilarQuestionsController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;
    const { k, threshold } = req.query;

    const result = await getSimilarQuestionsService({
      questionHash,
      k,
      threshold,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Similar questions fetched successfully",
      data: result.data,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================================
// TASK: T-17 - AI Question Draft Coach Controller
// Endpoint: POST /api/questions/draft-coach
// ============================================================================
export const generateQuestionDraftCoachController = async (
  req,
  res,
  next
) => {
  try {
    const { title, content } = req.body;

    const data = await generateQuestionDraftCoachService({
      title,
      content,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Draft suggestions generated",
      data,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================================
// TASK: T-11 - Semantic Search Questions Controller
// Endpoint: GET /api/questions/search
// ============================================================================
const SEARCH_DEFAULT_K = 5;

export const searchQuestionsSemanticController = async (req, res, next) => {
  try {
    const queryText = req.query.query.trim();
    const hasK = req.query.k !== undefined && req.query.k !== "";
    const hasThreshold =
      req.query.threshold !== undefined && req.query.threshold !== "";
    const k = hasK ? Number(req.query.k) : SEARCH_DEFAULT_K;
    const threshold = hasThreshold
      ? Number(req.query.threshold)
      : Number(process.env.RECOMMEND_THRESHOLD) || 0.75;

    const results = await searchQuestionsSemanticService(
      queryText,
      k,
      threshold
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Semantic search completed successfully",
      data: results,
      meta: {
        total: results.length,
        k,
        threshold,
        query: queryText,
        questionHash: null,
      },
    });
  } catch (error) {
    next(error);
  }
};
// ============================================================================
// TASK: T-18 - AI Answer Fit Evaluation Controller
// Endpoint: POST /api/questions/:questionHash/answer-fit
//
// Workflow Steps:
// 1. Extract target questionHash from request path parameters (req.params).
// 2. Extract proposed answerText from req.body.
// 3. Delegate evaluation to assessAnswerAgainstQuestionService.
// 4. Return HTTP 200 OK with success flag and evaluated fit data ({ level, note }).
// 5. Catch any unhandled errors and forward to global error handler via next(error).
// ============================================================================

/**
 * Controller function that handles the HTTP request to evaluate the relevance of a draft answer.
 *
 * @param {import('express').Request} req - Express request object containing path params and body.
 * @param {import('express').Response} res - Express response object used to send back JSON.
 * @param {import('express').NextFunction} next - Express next middleware function for error handling.
 */
export const assessAnswerAgainstQuestionController = async (req, res, next) => {
  try {
    // 1. Retrieve the 16-character hexadecimal hash from the route parameters (e.g. /:questionHash/answer-fit)
    const { questionHash } = req.params;

    // 2. Extract answerText from the request body as specified in task documentation
    const { answerText } = req.body;

    // 3. Invoke the AI evaluation service layer with the question hash and the draft answer text
    const data = await assessAnswerAgainstQuestionService({
      questionHash,
      answerText,
    });

    // 4. Respond with HTTP 200 OK along with standardized success JSON envelope
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Answer fit assessed",
      data, // Contains { level: "strong" | "partial" | "weak", note: "..." }
    });
  } catch (error) {
    // 5. If any error occurs (e.g., question not found or database failure), forward to global error handler
    next(error);
  }
};

// Export alias for convenient referencing across the application
export const assessAnswerFitController = assessAnswerAgainstQuestionController;

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Delete Question Controller
 * Endpoint: DELETE /api/questions/:questionHash
 * Access: Protected (Author only - validated in deleteQuestionService)
 *
 * Workflow Steps:
 * 1. Extract questionHash from URL params and authenticated userId from JWT.
 * 2. Call deleteQuestionService (throws 404 if missing, 403 if non-author).
 * 3. Return 200 OK confirming deletion (DB cascades answers/vectors/likes).
 * ============================================================================
 */
export const deleteQuestionController = async (req, res, next) => {
  try {
    // 1. Read questionHash param and verified user ID from req.user
    const { questionHash } = req.params;
    const userId = req.user.id;

    // 2. Delegate ownership verification and deletion to service layer
    const result = await deleteQuestionService({ questionHash, userId });

    // 3. Respond with standardized success envelope
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Question deleted successfully.",
      data: result,
    });
  } catch (error) {
    // Forward 403/404/500 errors to global error handler
    next(error);
  }
};

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Update Question Controller (Author Only)
 * Endpoint: PUT /api/questions/:questionHash
 * Access: Protected (Author only - validated in updateQuestionService)
 *
 * Workflow Steps:
 * 1. Extract questionHash from params, title/content from body, userId from JWT.
 * 2. Delegate ownership check and SQL UPDATE to updateQuestionService.
 * 3. Return 200 OK with updated question fields and updatedAt timestamp.
 * ============================================================================
 */
export const updateQuestionController = async (req, res, next) => {
  try {
    // 1. Extract validated path param, body fields, and JWT user ID
    const { questionHash } = req.params;
    const { title, content } = req.body;
    const userId = req.user.id;

    // 2. Verify author ownership and update record in MySQL
    const result = await updateQuestionService({
      questionHash,
      userId,
      title,
      content,
    });

    // 3. Send updated question payload back to client
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Question updated successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Toggle Question Like Controller
 * Endpoint: POST /api/questions/:questionHash/like
 * Access: Protected (Open to all authenticated users)
 *
 * Workflow Steps:
 * 1. Extract questionHash and authenticated req.user.id.
 * 2. Call toggleQuestionLikeService to insert or remove like atomically.
 * 3. Return 200 OK with updated liked/userLiked flags and total likesCount.
 * ============================================================================
 */
export const toggleQuestionLikeController = async (req, res, next) => {
  try {
    // 1. Identify target question and authenticated user
    const { questionHash } = req.params;
    const userId = req.user.id;

    // 2. Toggle record in question_likes table and fetch updated count
    const result = await toggleQuestionLikeService({ questionHash, userId });

    // 3. Return real-time toggle state so UI updates heart badge immediately
    res.status(StatusCodes.OK).json({
      success: true,
      message: result.liked ? "Question liked." : "Question unliked.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Get Question Like Status Controller
 * Endpoint: GET /api/questions/:questionHash/likes
 * Access: Protected (Persists active red heart color across page navigation)
 * ============================================================================
 */
export const getQuestionLikeStatusController = async (req, res, next) => {
  try {
    // 1. Read questionHash and current user ID from JWT
    const { questionHash } = req.params;
    const userId = req.user?.id;

    // 2. Query total like count and whether this user has liked the question
    const result = await getQuestionLikeStatusService({ questionHash, userId });

    // 3. Return { liked, userLiked, likesCount } for UI state hydration
    res.status(StatusCodes.OK).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * ============================================================================
 * AI Thread Summarizer / TL;DR Controller
 * Endpoint: POST /api/questions/:questionHash/summarize
 * ============================================================================
 */
export const summarizeThreadController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;
    const summary = await summarizeThreadService({ questionHash });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Discussion thread summarized successfully.",
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};

// Toggle bookmark status for a question (any authenticated user)
export const toggleQuestionBookmarkController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;
    const userId = req.user.id;

    const result = await toggleQuestionBookmarkService({ questionHash, userId });

    res.status(StatusCodes.OK).json({
      success: true,
      message: result.bookmarked ? "Question saved." : "Removed from saved.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// Fetch all questions saved by the authenticated user
export const getSavedQuestionsController = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const result = await getSavedQuestionsService({ userId });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Saved questions fetched successfully.",
      questions: result.questions,
      data: result.data,
    });
  } catch (error) {
    next(error);
  }
};
