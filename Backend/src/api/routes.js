import express from "express";
import authRoutes from "./auth/routes/auth.routes.js";
import questionRoutes from "./question/routes/question.routes.js";
import answerRoute from "./answer/routes/answer.routes.js";
import ragRoutes from "./Rag/routes/Rag.routes.js";
import userRoutes from "./user/routes/user.routes.js";
import adminRoutes from "./admin/routes/admin.routes.js";

import notificationRoutes from "./notification/routes/notification.routes.js";

export const mainRouter = express.Router();

// Authentication routes
mainRouter.use("/auth", authRoutes);

// User profile routes
mainRouter.use("/users", userRoutes);

// Question routes
mainRouter.use("/questions", questionRoutes);

// Answer routes
mainRouter.use("/answers", answerRoute);

// Knowledge Base (RAG) routes
mainRouter.use("/rag", ragRoutes);

// Admin dashboard routes (moderator / super admin only)
mainRouter.use("/admin", adminRoutes);



// ===== START by RG: notifications =====
mainRouter.use("/notifications", notificationRoutes);
// ===== END by RG: notifications =====