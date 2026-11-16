
export const getSingleQuestionController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;

    const result = await getSingleQuestionService(questionHash);

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Question fetched successfully.",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};
import { generateQuestionDraftCoachService } from "../service/geminiTextCoach.service.js";

/**
 * Returns AI tips that help the user improve a question draft.
 * POST /api/questions/draft-coach
 */
export const generateQuestionDraftCoachController = async (req, res, next) => {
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
import { StatusCodes } from 'http-status-codes';
import {
  getSimilarQuestionsService,
  listQuestionsService,
  parseListQuestionsQuery,
} from '../service/question.service.js';

/**
 * Handles GET /api/questions/:questionHash/similar requests.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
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
      message: 'Similar questions fetched successfully',
      data: result.data,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles GET /api/questions
 * Supports ?q=keyword, ?mine=true, ?page=1, ?limit=20
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next function.
 * @returns {Promise<void>}
 */
export const listQuestionsController = async (req, res, next) => {
  try {
    const { keyword, mine, page, limit } = parseListQuestionsQuery(req.query);

    const result = await listQuestionsService({
      keyword,
      mine,
      userId: req.user.id,
      page,
      limit,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      questions: result.questions,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

// *******************************************
// START: Semantic search controller, by RG for task 11
// *******************************************

// This import sits here, at the bottom, so the team's top lines stay
// untouched. It brings only OUR new function, so no name is repeated.
// "StatusCodes" is already imported at the top of this file.
import { searchQuestionsSemanticService } from '../service/question.service.js';

// If the user sends no k, we give 5 results.
const SEARCH_DEFAULT_K = 5;

// If the user sends no threshold, we use the .env value, or 0.75.
const SEARCH_DEFAULT_THRESHOLD =
  Number(process.env.RECOMMEND_THRESHOLD) || 0.75;

/**
 * Handles GET /api/questions/search
 * Supports ?query=words&k=5&threshold=0.75
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next function.
 * @returns {Promise<void>}
 */
export const searchQuestionsSemanticController = async (req, res, next) => {
  try {
    // 1. The typed words. We remove spaces at the start and end.
    const queryText = req.query.query.trim();

    // 2. k and threshold come as text, so we make them numbers.
    //    If they are missing, we use the default values.
    const k = req.query.k ? Number(req.query.k) : SEARCH_DEFAULT_K;
    const threshold = req.query.threshold
      ? Number(req.query.threshold)
      : SEARCH_DEFAULT_THRESHOLD;

    // 3. Ask the service to do the real work.
    const results = await searchQuestionsSemanticService(
      queryText,
      k,
      threshold,
    );

    // 4. Send the answer, in the shape the task asks for.
    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Semantic search completed successfully',
      data: results,
      meta: {
        total: results.length, // how many we found
        k, // the most we asked for
        threshold, // the score limit we used
        query: queryText, // the words the user typed
        questionHash: null, // not used in this endpoint
      },
    });
  } catch (error) {
    // 5. Any error goes to the global error handler.
    next(error);
  }
};

// *******************************************
// END: Semantic search controller, by RG for task 11
// *******************************************

