import { StatusCodes } from "http-status-codes";
import {
  createAnswerService,
  deleteAnswerService,
  updateAnswerService,
  toggleAnswerLikeService,
  toggleAnswerDislikeService,
  getAnswerLikeStatusService,
  toggleAcceptedAnswerService,
} from "../service/answer.sevice.js";

/**
 * Handles creating a
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next function.
 * @returns {Promise<void>}
 */
export const createAnswerController = async (req, res, next) => {
  try {
    const { questionId, content } = req.body;
    const answer = await createAnswerService({
      questionId,
      content,
      userId: req.user.id,
    });

    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Answer posted successfully.",
      data: answer,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles deleting an answer owned by the authenticated user
 */
export const deleteAnswerController = async (req, res, next) => {
  try {
    const { answerId } = req.params;
    const userId = req.user.id;

    const result = await deleteAnswerService({ answerId, userId });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Answer deleted successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles updating an answer (Author Only)
 * Endpoint: PUT /api/answers/:answerId
 */
export const updateAnswerController = async (req, res, next) => {
  try {
    const { answerId } = req.params;
    const { content } = req.body;
    const userId = req.user.id;

    const result = await updateAnswerService({
      answerId,
      userId,
      content,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Answer updated successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles toggling like on an answer (Anyone can like)
 * Endpoint: POST /api/answers/:answerId/like
 */
export const toggleAnswerLikeController = async (req, res, next) => {
  try {
    const { answerId } = req.params;
    const userId = req.user.id;

    const result = await toggleAnswerLikeService({ answerId, userId });

    res.status(StatusCodes.OK).json({
      success: true,
      message: result.liked ? "Answer liked." : "Answer like removed.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles toggling dislike on an answer (Anyone can dislike)
 * Endpoint: POST /api/answers/:answerId/dislike
 */
export const toggleAnswerDislikeController = async (req, res, next) => {
  try {
    const { answerId } = req.params;
    const userId = req.user.id;

    const result = await toggleAnswerDislikeService({ answerId, userId });

    res.status(StatusCodes.OK).json({
      success: true,
      message: result.disliked ? "Answer disliked." : "Answer dislike removed.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles fetching like count on an answer
 * Endpoint: GET /api/answers/:answerId/likes
 */
export const getAnswerLikeStatusController = async (req, res, next) => {
  try {
    const { answerId } = req.params;
    const userId = req.user?.id;

    const result = await getAnswerLikeStatusService({ answerId, userId });

    res.status(StatusCodes.OK).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles toggling mark as accepted solution for an answer (Question Author Only)
 * Endpoint: POST /api/answers/:answerId/accept
 */
export const toggleAcceptedAnswerController = async (req, res, next) => {
  try {
    const { answerId } = req.params;
    const userId = req.user.id;

    const result = await toggleAcceptedAnswerService({ answerId, userId });

    res.status(StatusCodes.OK).json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
