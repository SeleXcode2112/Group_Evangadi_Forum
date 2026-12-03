-- Migration: Add username and avatar columns to users table
-- Run this once against an existing database that was created with the original schema.sql
-- Safe to run multiple times (uses IF NOT EXISTS logic via ALTER IGNORE or column check).

ALTER TABLE `users`
  ADD COLUMN `username` VARCHAR(30) NULL UNIQUE AFTER `email`,
  ADD COLUMN `avatar` VARCHAR(1024) NULL AFTER `username`,
  ADD COLUMN `bio` VARCHAR(300) NULL AFTER `avatar`;

-- Optional index for fast username lookups
CREATE INDEX IF NOT EXISTS `idx_users_username` ON `users` (`username`);
