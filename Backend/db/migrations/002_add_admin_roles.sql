-- Migration: Admin dashboard (roles, suspension, audit log)
-- Run this once against an existing database created before the admin feature.
-- (The server also applies these changes automatically on startup via runSchemaMigrations.)

ALTER TABLE `users`
  ADD COLUMN `role` ENUM('user', 'moderator', 'super_admin') NOT NULL DEFAULT 'user' AFTER `reputation`,
  ADD COLUMN `is_suspended` BOOLEAN NOT NULL DEFAULT FALSE AFTER `role`;

CREATE INDEX `idx_users_role` ON `users` (`role`);

CREATE TABLE IF NOT EXISTS `admin_audit_log` (
  `log_id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `actor_id` INT NULL,
  `action` VARCHAR(50) NOT NULL,
  `target_type` VARCHAR(20) NOT NULL,
  `target_id` INT NOT NULL,
  `details` JSON NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`actor_id`) REFERENCES `users`(`user_id`) ON DELETE SET NULL,
  INDEX `idx_admin_audit_log_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Promote the first super admin manually (nobody can promote themselves via the API):
-- UPDATE `users` SET `role` = 'super_admin' WHERE `email` = 'your-email@example.com';
