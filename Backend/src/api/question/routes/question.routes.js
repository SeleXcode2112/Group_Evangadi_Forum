import express from 'express';
import { authenticateUser } from '../../../middleware/authentication.js';
import {
  getSimilarQuestionsController,
  listQuestionsController,
} from '../controller/question.controller.js';
import getSimilarQuestionsValidation, {
  listQuestionsValidation,
} from '../validations/question.validation.js';

const router = express.Router();

// Every question route requires a logged-in user.
router.use(authenticateUser);

/**
 * @route GET /api/questions
 * @desc List questions (newest first) with optional keyword search and "mine" filter
 * @query q, mine, page, limit
 * @access Private
 */
router.get('/', listQuestionsValidation, listQuestionsController);

/**
 * @route GET /api/questions/:questionHash/similar
 * @desc Find similar questions based on cosine similarity of vector embeddings
 * @access Protected
 */
router.get(
  '/:questionHash/similar',
  getSimilarQuestionsValidation,
  getSimilarQuestionsController,
);

export default router;
