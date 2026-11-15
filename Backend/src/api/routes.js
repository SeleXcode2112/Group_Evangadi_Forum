import express from "express";
import authRoutes from "./auth/routes/auth.routes.js";
import questionRoutes from "./question/routes/question.routes.js";

export const mainRouter = express.Router();

mainRouter.use("/auth", authRoutes);
mainRouter.use("/questions", questionRoutes);
