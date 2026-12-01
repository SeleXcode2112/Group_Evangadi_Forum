// ===== START by RG: notifications =====
/*
 * Notifications API service: list my notifications, mark one as read,
 * and mark all as read. Uses the shared Axios client, so the token
 * is attached automatically.
 */
import { apiClient } from "../core/api.client.js";

// Get my notifications (newest first) and the unread count
export async function getNotifications() {
  const res = await apiClient.get("/api/notifications");
  // Returns { notifications: [...], unreadCount: number }
  return res.data?.data || { notifications: [], unreadCount: 0 };
}

// Mark one notification as read
export async function markNotificationRead(id) {
  const res = await apiClient.patch(`/api/notifications/${id}/read`);
  return res.data?.data || res.data;
}

// Mark all my notifications as read
export async function markAllNotificationsRead() {
  const res = await apiClient.patch("/api/notifications/read-all");
  return res.data?.data || res.data;
}
// ===== END by RG: notifications =====