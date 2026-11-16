
router.get(
  "/:questionHash",
  authenticateUser,
  getSingleQuestionValidation,
  getSingleQuestionController,
);

export default router;
=======
import express from "express";
import { generateQuestionDraftCoachController } from "../controller/question.controller.js";
import { generateQuestionDraftCoachValidation } from "../validations/question.validation.js";
// Check the real file name inside src/middleware (for example auth.middleware.js)
import { authenticateUser } from "../../../middleware/authentication.js";

const router = express.Router();

/**
 * @route POST /api/questions/draft-coach
 * @desc Get AI suggestions to improve a question draft
 * @access Private
 */
router.post(
    "/draft-coach",
    authenticateUser,
    generateQuestionDraftCoachValidation,
    generateQuestionDraftCoachController,
);

import { authenticateUser } from '../../../middleware/authentication.js';
import {
  getSimilarQuestionsController,
  listQuestionsController,
} from '../controller/question.controller.js';
import getSimilarQuestionsValidation, {
  listQuestionsValidation,
} from '../validations/question.validation.js';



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

// *******************************************
// START: Semantic search route, by RG for task 11
// *******************************************

// These imports sit here, at the bottom, so the team's top lines stay
// untouched. They bring only OUR new names, so nothing is repeated.
import { searchQuestionsSemanticController } from '../controller/question.controller.js';
import { searchQuestionsSemanticValidation } from '../validations/question.validation.js';

/**
 * @route GET /api/questions/search
 * @desc Find saved questions that match the typed words (AI search)
 * @query query (min 5 chars), k (1 to 20, default 5), threshold (0 to 1, default 0.75)
 * @access Private
 */
// Order: 1) input check, 2) controller. (Login is checked at the top.)
router.get(
  '/search',
  searchQuestionsSemanticValidation,
  searchQuestionsSemanticController,
);

// *******************************************
// END: Semantic search route, by RG for task 11
// *******************************************

