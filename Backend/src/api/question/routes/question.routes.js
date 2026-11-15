import express from 'express';
import { authenticateUser } from '../../../middleware/authentication.js';
import { listQuestionsController } from '../controller/question.controller.js';
import { listQuestionsValidation } from '../validations/question.validation.js';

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

export default router;
