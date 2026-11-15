import { body } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

export const generateQuestionDraftCoachValidation = [
    // Title is optional; an empty string counts as "not provided".
    // express-validator v6: use .optional({ checkFalsy: true }) instead.
    body("title")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Question title must be a string")
        .bail()
        .trim()
        .isLength({ min: 5, max: 255 })
        .withMessage("Question title must be between 5 and 255 characters"),

    // Content is required
    body("content")
        .notEmpty()
        .withMessage("Question content is required")
        .bail()
        .isString()
        .withMessage("Question content must be a string")
        .bail()
        .trim()
        .isLength({ min: 10, max: 10000 })
        .withMessage(
            "Question content must be between 10 and 10000 characters",
        ),

    validationErrorHandler,
];
