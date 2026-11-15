import { StatusCodes } from "http-status-codes";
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
  listQuestionsService,
  parseListQuestionsQuery,
} from '../service/question.service.js';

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
