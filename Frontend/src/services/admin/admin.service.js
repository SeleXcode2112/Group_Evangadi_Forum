import { apiClient } from "../core/api.client.js";

/**
 * Admin dashboard API (moderator / super admin only).
 * Every call goes through apiClient, which attaches the JWT automatically.
 * The backend re-checks the caller's role on every request.
 */

/** Platform totals + 14-day activity. */
async function getStats() {
  const response = await apiClient.get("/api/admin/stats");
  return response.data;
}

/**
 * @param {{ search?: string, role?: string, status?: string, page?: number, limit?: number }} params
 */
async function listUsers(params = {}) {
  const response = await apiClient.get("/api/admin/users", { params });
  return response.data;
}

/** Super admin only. */
async function updateUserRole(userId, role) {
  const response = await apiClient.patch(`/api/admin/users/${userId}/role`, {
    role,
  });
  return response.data.user;
}

async function updateUserStatus(userId, suspended, reason) {
  const response = await apiClient.patch(`/api/admin/users/${userId}/status`, {
    suspended,
    ...(reason ? { reason } : {}),
  });
  return response.data.user;
}

/** @param {{ search?: string, page?: number, limit?: number }} params */
async function listQuestions(params = {}) {
  const response = await apiClient.get("/api/admin/questions", { params });
  return response.data;
}

async function deleteQuestion(questionId, reason) {
  const response = await apiClient.delete(`/api/admin/questions/${questionId}`, {
    data: reason ? { reason } : {},
  });
  return response.data;
}

/** @param {{ search?: string, page?: number, limit?: number }} params */
async function listAnswers(params = {}) {
  const response = await apiClient.get("/api/admin/answers", { params });
  return response.data;
}

async function deleteAnswer(answerId, reason) {
  const response = await apiClient.delete(`/api/admin/answers/${answerId}`, {
    data: reason ? { reason } : {},
  });
  return response.data;
}

/** Super admin only. */
async function listAuditLog(params = {}) {
  const response = await apiClient.get("/api/admin/audit-log", { params });
  return response.data;
}

/** Roles that may open the admin dashboard. */
export const STAFF_ROLES = ["moderator", "super_admin"];

export const isStaff = (user) => STAFF_ROLES.includes(user?.role);

export const isSuperAdmin = (user) => user?.role === "super_admin";

/** Pulls the backend's { msg } error text out of an axios error. */
export const getAdminErrorMessage = (error, fallback = "Something went wrong.") =>
  error?.response?.data?.msg || error?.message || fallback;

export const adminService = {
  getStats,
  listUsers,
  updateUserRole,
  updateUserStatus,
  listQuestions,
  deleteQuestion,
  listAnswers,
  deleteAnswer,
  listAuditLog,
};
