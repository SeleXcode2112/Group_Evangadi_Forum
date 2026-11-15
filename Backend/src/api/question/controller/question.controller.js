import { StatusCodes } from "http-status-codes";
import { generateQuestionDraftCoachService } from "../service/geminiTextCoach.service.js";

/**
 * Returns AI tips that help the user improve a question draft.
 * POST /api/questions/draft-coach
 */
export const generateQuestionDraftCoachController = async (req, res, next) => {
    try {
        const { title, content } = req.body;

        const data = await generateQuestionDraftCoachService({
            title,
            content,
        });

        res.status(StatusCodes.OK).json({
            success: true,
            message: "Draft suggestions generated",
            data,
        });
    } catch (error) {
        next(error);
    }
};
