import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";

import {
    createQuestionController,
    deleteQuestionController,
    updateQuestionController,
    toggleQuestionLikeController,
    getQuestionLikeStatusController,
    assessAnswerAgainstQuestionController,
    generateQuestionDraftCoachController,
    getQuestionsController,
    getSimilarQuestionsController,
    getSingleQuestionController,
    searchQuestionsSemanticController,
    summarizeThreadController,
} from "../controller/question.controller.js";

import {
    createQuestionValidation,
    deleteQuestionValidation,
    updateQuestionValidation,
    questionHashParamValidation,
    assessAnswerAgainstQuestionValidation,
    generateQuestionDraftCoachValidation,
    getQuestionsValidation,
    getSimilarQuestionsValidation,
    getSingleQuestionValidation,
    searchQuestionsSemanticValidation,
} from "../validations/question.validation.js";

const router = express.Router();

// All question routes require authentication.
router.use(authenticateUser);

// Create a question.
router.post("/", createQuestionValidation, createQuestionController);

// List questions.
router.get("/", getQuestionsValidation, getQuestionsController);

// Semantic search.
router.get(
    "/search",
    searchQuestionsSemanticValidation,
    searchQuestionsSemanticController,
);

// AI Question Draft Coach (T-17).
router.post(
    "/draft-coach",
    generateQuestionDraftCoachValidation,
    generateQuestionDraftCoachController,
);

// Get a single question.
router.get(
    "/:questionHash",
    getSingleQuestionValidation,
    getSingleQuestionController,
);

// Find similar questions.
router.get(
    "/:questionHash/similar",
    getSimilarQuestionsValidation,
    getSimilarQuestionsController,
);

// AI Answer Fit Assessment (T-18).
router.post(
    "/:questionHash/answer-fit",
    assessAnswerAgainstQuestionValidation,
    assessAnswerAgainstQuestionController,
);

// Summarize discussion.
router.post(
    "/:questionHash/summarize",
    questionHashParamValidation,
    summarizeThreadController,
);

// Delete question.
router.delete(
    "/:questionHash",
    deleteQuestionValidation,
    deleteQuestionController,
);

// Update question.
router.put(
    "/:questionHash",
    updateQuestionValidation,
    updateQuestionController,
);

// Toggle question like.
router.post(
    "/:questionHash/like",
    questionHashParamValidation,
    toggleQuestionLikeController,
);

// Get question like status.
router.get(
    "/:questionHash/likes",
    questionHashParamValidation,
    getQuestionLikeStatusController,
);

export default router;
