import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";
import {
    getProfileController,
    updateProfileController,
    updatePasswordController,
    updateAvatarController,
    getPublicMemberProfileController,
    deleteAccountController,
} from "../controller/user.controller.js";
import {
    updateProfileValidation,
    updatePasswordValidation,
    memberIdParamValidation,
    deleteAccountValidation,
} from "../validations/user.validation.js";
import { uploadAvatar } from "../config/user.upload.config.js";

const router = express.Router();

// All user profile routes require authentication
router.use(authenticateUser);

/**
 * @route  GET /api/users/profile
 * @desc   Get the authenticated user's profile
 * @access Private
 */
router.get("/profile", getProfileController);

/**
 * @route  PUT /api/users/profile
 * @desc   Update name and optional username
 * @access Private
 */
router.put("/profile", updateProfileValidation, updateProfileController);

/**
 * @route  DELETE /api/users/profile
 * @desc   Permanently delete the authenticated user's account
 * @access Private
 */
router.delete("/profile", deleteAccountValidation, deleteAccountController);

/**
 * @route  PUT /api/users/password
 * @desc   Change the user's password
 * @access Private
 */
router.put("/password", updatePasswordValidation, updatePasswordController);

/**
 * @route  PUT /api/users/avatar
 * @desc   Upload and set a new profile picture
 * @access Private
 */
router.put("/avatar", uploadAvatar.single("avatar"), updateAvatarController);

/**
 * @route  GET /api/users/:userId/public-profile
 * @desc   Get public profile & activity portfolio for any cohort member
 * @access Private
 */
router.get(
    "/:userId/public-profile",
    memberIdParamValidation,
    getPublicMemberProfileController,
);

export default router;
