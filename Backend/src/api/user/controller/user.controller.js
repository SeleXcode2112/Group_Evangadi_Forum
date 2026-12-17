import { StatusCodes } from "http-status-codes";
import {
    getProfileService,
    updateProfileService,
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
 * PUT /api/users/avatar
 * Uploads and sets a new profile avatar.
 * Expects multipart/form-data with field "avatar".
 */
export const updateAvatarController = async (req, res, next) => {
    try {
        if (!req.file || !req.file.buffer) {
            return res
                .status(StatusCodes.BAD_REQUEST)
                .json({ success: false, message: "No file uploaded." });
        }
        // Store uploaded avatar as a base64 data URL so it survives ephemeral hosts (e.g., Render Free Tier)
        const base64Data = req.file.buffer.toString("base64");
        const avatarUrl = `data:${req.file.mimetype};base64,${base64Data}`;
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
