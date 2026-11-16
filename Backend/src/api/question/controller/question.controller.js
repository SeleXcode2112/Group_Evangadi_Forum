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
