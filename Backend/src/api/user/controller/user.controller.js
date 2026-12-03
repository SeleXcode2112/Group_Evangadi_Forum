import { StatusCodes } from "http-status-codes";
import {
    getProfileService,
    updateProfileService,
    updatePasswordService,
    updateAvatarService,
    getPublicMemberProfileService,
    deleteAccountService,
} from "../service/user.service.js";

/**
 * GET /api/users/profile
 * Returns the authenticated user's profile.
 */
export const getProfileController = async (req, res, next) => {
    try {
        const profile = await getProfileService(req.user.id);
        res.status(StatusCodes.OK).json({ success: true, user: profile });
    } catch (error) {
        next(error);
    }
};

/**
 * PUT /api/users/profile
 * Updates firstName, lastName, and optionally username.
 */
/**
 * PUT /api/users/profile
 * Updates firstName, lastName, and bio.
 */
export const updateProfileController = async (req, res, next) => {
    try {
        const { firstName, lastName, bio } = req.body;

        const updatedUser = await updateProfileService(req.user.id, {
            firstName,
            lastName,
            bio,
        });

        res.status(StatusCodes.OK).json({
            success: true,
            user: updatedUser,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * PUT /api/users/password
 * Changes the user's password (requires current password).
 */
export const updatePasswordController = async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body;
        await updatePasswordService(req.user.id, {
            currentPassword,
            newPassword,
        });
        res.status(StatusCodes.OK).json({
            success: true,
            message: "Password updated successfully.",
        });
    } catch (error) {
        next(error);
    }
};

/**
 * PUT /api/users/avatar
 * Uploads and sets a new profile avatar.
 * Expects multipart/form-data with field "avatar".
 */
export const updateAvatarController = async (req, res, next) => {
    try {
        if (!req.file) {
            return res
                .status(StatusCodes.BAD_REQUEST)
                .json({ success: false, message: "No file uploaded." });
        }
        // Build a publicly accessible URL from the uploaded file path
        const baseUrl = `${req.protocol}://${req.get("host")}`;
        const avatarUrl = `${baseUrl}/uploads/avatars/${req.file.filename}`;
        const updatedUser = await updateAvatarService(req.user.id, avatarUrl);
        res.status(StatusCodes.OK).json({ success: true, user: updatedUser });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/users/:userId/public-profile
 * Returns a member's public profile, contribution stats, and recent Q&A activity.
 */
export const getPublicMemberProfileController = async (req, res, next) => {
    try {
        const data = await getPublicMemberProfileService(req.params.userId);
        res.status(StatusCodes.OK).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

/**
 * DELETE /api/users/profile
 * Permanently deletes the authenticated user's account after password verification.
 */
export const deleteAccountController = async (req, res, next) => {
    try {
        const result = await deleteAccountService(req.user.id, {
            password: req.body?.password,
        });
        res.status(StatusCodes.OK).json({
            success: true,
            message: "Your account has been permanently deleted.",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};
