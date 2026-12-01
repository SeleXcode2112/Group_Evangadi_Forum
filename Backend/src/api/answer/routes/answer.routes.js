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
 * @route DELETE /api/answers/:answerId
 * @desc Delete an answer (Author only)
 * @access Protected
 */
router.delete(
  "/:answerId",
  authenticateUser,
  deleteAnswerValidation,
  deleteAnswerController,
);

/**
 * @route PUT /api/answers/:answerId
 * @desc Update an answer (Author only)
 * @access Protected
 */
router.put(
  "/:answerId",
  authenticateUser,
  updateAnswerValidation,
  updateAnswerController,
);

/**
 * @route POST /api/answers/:answerId/like
 * @desc Toggle like on an answer (Anyone can like)
 * @access Protected
 */
router.post(
  "/:answerId/like",
  authenticateUser,
  answerIdParamValidation,
  toggleAnswerLikeController,
);

/**
 * @route POST /api/answers/:answerId/dislike
 * @desc Toggle dislike on an answer (Anyone can dislike)
 * @access Protected
 */
router.post(
  "/:answerId/dislike",
  authenticateUser,
  answerIdParamValidation,
  toggleAnswerDislikeController,
);

/**
 * @route GET /api/answers/:answerId/likes
 * @desc Get like status for an answer
 * @access Protected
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
