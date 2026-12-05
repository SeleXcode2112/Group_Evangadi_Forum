import { apiClient } from "../core/api.client.js";

/**
 * Fetches the authenticated user's profile.
 */
async function getProfile() {
  const response = await apiClient.get("/api/users/profile");
  return response.data.user;
}

/**
 * Updates name and optional username.
 * @param {{ firstName, lastName, username? }} data
 */
/**
 * Updates the user's first name, last name, and bio.
 * @param {{ firstName: string, lastName: string, bio?: string }} data
 */
async function updateProfile(data) {
  const response = await apiClient.put("/api/users/profile", data);
  return response.data.user;
}

/**
 * Changes the user's password.
 * @param {{ currentPassword, newPassword }} data
 */
async function updatePassword(data) {
  const response = await apiClient.put("/api/users/password", data);
  return response.data;
}

/**
 * Uploads a new avatar image.
 * @param {File} file
 */
async function updateAvatar(file) {
  const formData = new FormData();
  formData.append("avatar", file);
  const response = await apiClient.put("/api/users/avatar", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data.user;
}

/**
 * Fetches public portfolio, stats, and recent Q&A activity for any cohort member.
 * @param {number|string} userId
 */
async function getMemberProfile(userId) {
  const response = await apiClient.get(`/api/users/${userId}/public-profile`);
  return response.data.data;
}

/**
 * Permanently deletes the authenticated user's account after password confirmation.
 * @param {string} password
 */
async function deleteAccount(password) {
  const response = await apiClient.delete("/api/users/profile", {
    data: { password },
  });
  return response.data;
}

export const userService = {
  getProfile,
  updateProfile,
  updatePassword,
  updateAvatar,
  getMemberProfile,
  deleteAccount,
};
