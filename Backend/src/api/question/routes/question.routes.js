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

export default router;
