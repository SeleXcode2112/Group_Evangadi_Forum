import express from "express";
import { getSimilarQuestionsController } from "../controller/question.controller.js";
import getSimilarQuestionsValidation from "../validations/question.validation.js";
import { authenticateUser } from "../../../middleware/authentication.js";

const router = express.Router();

/**
 * @route GET /api/questions/:questionHash/similar
 * @desc Find similar questions based on cosine similarity of vector embeddings
 * @access Protected
 */
router.get(
  "/:questionHash/similar",
  authenticateUser,
  getSimilarQuestionsValidation,
  getSimilarQuestionsController,
);

export default router;
