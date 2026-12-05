import { StatusCodes } from "http-status-codes";
import {
  createAnswerService,
  deleteAnswerService,
  updateAnswerService,
  toggleAnswerLikeService,
  toggleAnswerDislikeService,
  getAnswerLikeStatusService,
  toggleAcceptedAnswerService,
  createAnswerCommentService,
  updateAnswerCommentService,
  deleteAnswerCommentService,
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
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Delete Answer Controller (Author Only)
 * Endpoint: DELETE /api/answers/:answerId
 * Delegates ownership verification (403 if mismatch) & deletion to service.
 * ============================================================================
 */
export const deleteAnswerController = async (req, res, next) => {
  try {
    // Extract answerId from URL and verified userId from JWT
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
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Update Answer Controller (Author Only)
 * Endpoint: PUT /api/answers/:answerId
 * Delegates ownership guard and SQL UPDATE to updateAnswerService.
 * ============================================================================
 */
export const updateAnswerController = async (req, res, next) => {
  try {
    // Extract validated answerId, updated content body, and JWT userId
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
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Toggle Answer Like Controller (Anyone Authenticated)
 * Endpoint: POST /api/answers/:answerId/like
 * Returns updated like/dislike counts and active reaction booleans.
 * ============================================================================
 */
export const toggleAnswerLikeController = async (req, res, next) => {
  try {
    const { answerId } = req.params;
    const userId = req.user.id;

    // Toggles 'like' or switches from 'dislike' -> 'like' in answer_reactions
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
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Toggle Answer Dislike Controller (Anyone Authenticated)
 * Endpoint: POST /api/answers/:answerId/dislike
 * Returns updated like/dislike counts and active reaction booleans.
 * ============================================================================
 */
export const toggleAnswerDislikeController = async (req, res, next) => {
  try {
    const { answerId } = req.params;
    const userId = req.user.id;

    // Toggles 'dislike' or switches from 'like' -> 'dislike' in answer_reactions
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
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Get Answer Like & Dislike Status Controller
 * Endpoint: GET /api/answers/:answerId/likes
 * Persists userLiked / userDisliked highlight states across page reloads.
 * ============================================================================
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

// Handle creating a follow-up comment under an answer
export const createAnswerCommentController = async (req, res, next) => {
  try {
    const { answerId } = req.params;
    const { content } = req.body;
    const userId = req.user.id;

    const newComment = await createAnswerCommentService({ answerId, userId, content });

    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Comment posted successfully.",
      data: newComment,
    });
  } catch (error) {
    next(error);
  }
};

// Handle updating a follow-up comment (author only)
export const updateAnswerCommentController = async (req, res, next) => {
  try {
    const { commentId } = req.params;
    const { content } = req.body;
    const userId = req.user.id;

    const updatedComment = await updateAnswerCommentService({ commentId, userId, content });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Comment updated successfully.",
      data: updatedComment,
    });
  } catch (error) {
    next(error);
  }
};

// Handle deleting a follow-up comment (author only)
export const deleteAnswerCommentController = async (req, res, next) => {
  try {
    const { commentId } = req.params;
    const userId = req.user.id;

    const result = await deleteAnswerCommentService({ commentId, userId });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Comment deleted successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
