import { body, param } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

export const updateProfileValidation = [
    body("firstName")
        .notEmpty()
        .withMessage("First name is required")
        .isString()
        .withMessage("First name must be a string")
        .isLength({ min: 2 })
        .withMessage("First name must be at least 2 characters"),

    body("lastName")
        .notEmpty()
        .withMessage("Last name is required")
        .isString()
        .withMessage("Last name must be a string")
        .isLength({ min: 2 })
        .withMessage("Last name must be at least 2 characters"),

    body("bio")
        .optional({ nullable: true })
        .isString()
        .withMessage("Bio must be a string")
        .isLength({ max: 300 })
        .withMessage("Bio cannot exceed 300 characters"),

    validationErrorHandler,
];

export const memberIdParamValidation = [
    param("userId")
        .isInt({ min: 1 })
        .withMessage("Valid member ID is required"),
    validationErrorHandler,
];

export const deleteAccountValidation = [
    body("password")
        .notEmpty()
        .withMessage("Current password is required to delete your account."),
    validationErrorHandler,
];
