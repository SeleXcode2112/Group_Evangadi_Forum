import express from "express";
import {
  createAnswerController,
  deleteAnswerController,
  updateAnswerController,
  toggleAnswerLikeController,
  toggleAnswerDislikeController,
  getAnswerLikeStatusController,
  toggleAcceptedAnswerController,
  createAnswerCommentController,
  updateAnswerCommentController,
  deleteAnswerCommentController,
} from "../controller/answer.controller.js";
import {
  createAnswerValidation,
  deleteAnswerValidation,
  updateAnswerValidation,
  answerIdParamValidation,
  createAnswerCommentValidation,
  commentIdParamValidation,
  updateAnswerCommentValidation,
} from "../validation/answer.validation.js";
import { authenticateUser } from "../../../middleware/authentication.js";

const router = express.Router();

/**
 * @route POST /api/answers
 * @desc Post a new answer
 * @access Protected
 */
router.post(
  "/",
  authenticateUser,
  createAnswerValidation,
  createAnswerController,
);

// Update a follow-up comment by commentId (placed before /:answerId routes)
router.put(
  "/comments/:commentId",
  authenticateUser,
  updateAnswerCommentValidation,
  updateAnswerCommentController,
);

// Delete a follow-up comment by commentId (placed before /:answerId routes)
router.delete(
  "/comments/:commentId",
  authenticateUser,
  commentIdParamValidation,
  deleteAnswerCommentController,
);

// Post a follow-up comment under a specific answer
router.post(
  "/:answerId/comments",
  authenticateUser,
  createAnswerCommentValidation,
  createAnswerCommentController,
);

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Delete Answer (Author Only)
 * @route  DELETE /api/answers/:answerId
 * @desc   Delete an answer owned by the authenticated author (non-authors get 403)
 * @access Protected (authenticateUser -> deleteAnswerValidation -> deleteAnswerController)
 * ============================================================================
 */
router.delete(
  "/:answerId",
  authenticateUser,
  deleteAnswerValidation,
  deleteAnswerController,
);

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Edit & Update Answer (Author Only)
 * @route  PUT /api/answers/:answerId
 * @desc   Update answer content (min 20 chars; non-authors receive 403 Forbidden)
 * @access Protected (authenticateUser -> updateAnswerValidation -> updateAnswerController)
 * ============================================================================
 */
router.put(
  "/:answerId",
  authenticateUser,
  updateAnswerValidation,
  updateAnswerController,
);

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Toggle Answer Like (Open to All Auth Users)
 * @route  POST /api/answers/:answerId/like
 * @desc   Toggles 'like' on an answer; automatically switches if 'dislike' was active
 * @access Protected
 * ============================================================================
 */
router.post(
  "/:answerId/like",
  authenticateUser,
  answerIdParamValidation,
  toggleAnswerLikeController,
);

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Toggle Answer Dislike (Open to All Auth Users)
 * @route  POST /api/answers/:answerId/dislike
 * @desc   Toggles 'dislike' on an answer; automatically switches if 'like' was active
 * @access Protected
 * ============================================================================
 */
router.post(
  "/:answerId/dislike",
  authenticateUser,
  answerIdParamValidation,
  toggleAnswerDislikeController,
);

/**
 * ============================================================================
 * ADDITIONAL FUNCTIONALITY: Get Answer Like & Dislike Status
 * @route  GET /api/answers/:answerId/likes
 * @desc   Returns likesCount, dislikesCount, userLiked, and userDisliked status
 * @access Protected
 * ============================================================================
 */
router.get(
  "/:answerId/likes",
  authenticateUser,
  answerIdParamValidation,
  getAnswerLikeStatusController,
);

/**
 * @route POST /api/answers/:answerId/accept
 * @desc Toggle mark as accepted solution (Question author only)
 * @access Protected
 */
router.post(
  "/:answerId/accept",
  authenticateUser,
  answerIdParamValidation,
  toggleAcceptedAnswerController,
);

export default router;
