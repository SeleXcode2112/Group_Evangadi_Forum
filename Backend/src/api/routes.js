import express from 'express';
import authRoutes from './auth/routes/auth.routes.js';
import questionRoutes from './question/routes/question.routes.js';
import answerRoute from "./answer/routes/answer.routes.js";
import ragRoutes from "./rag/routes/Rag.routes.js";

export const mainRouter = express.Router();

// Authentication routes
mainRouter.use('/auth', authRoutes);

// Question routes
mainRouter.use('/questions', questionRoutes);

// Answer routes
mainRouter.use("/answers", answerRoute);

// Knowledge Base (RAG) routes
mainRouter.use("/rag", ragRoutes);
