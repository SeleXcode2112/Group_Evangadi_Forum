-- ============================================================
-- Notifications setup. Run this WHOLE file at once.
-- WARNING: the first block deletes the old notifications table
-- and all notifications saved in it.
-- ============================================================

-- ===== START: clean up old version =====
DROP TRIGGER IF EXISTS trg_notify_new_answer;
DROP TRIGGER IF EXISTS trg_notify_answer_like;
DROP TRIGGER IF EXISTS trg_notify_answer_like_update;
DROP TRIGGER IF EXISTS trg_notify_question_like;
DROP TRIGGER IF EXISTS trg_notify_answer_solution;
DROP TABLE IF EXISTS notifications;
-- ===== END: clean up old version =====


-- ===== START by RG: notifications table =====
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  type VARCHAR(20) NOT NULL DEFAULT 'reply',
  actor_id BIGINT  NULL,
  answer_id BIGINT NULL,
  message VARCHAR(255) NOT NULL,
  question_hash VARCHAR(16) NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- ===== END by RG: notifications table =====


-- ===== START : answer_reactions safety =====
CREATE TABLE IF NOT EXISTS answer_reactions (
  user_id BIGINT NOT NULL,
  answer_id BIGINT NOT NULL,
  reaction ENUM('like', 'dislike') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, answer_id),
  INDEX idx_answer_reactions_answer_id (answer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- ===== END : answer_reactions safety =====


-- ===== START : question_likes safety =====
CREATE TABLE IF NOT EXISTS question_likes (
  user_id BIGINT NOT NULL,
  question_id BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- ===== END : question_likes safety =====

-- ===== START : reply notification trigger =====
CREATE TRIGGER trg_notify_new_answer
AFTER INSERT ON answers
FOR EACH ROW
INSERT INTO notifications (user_id, type, actor_id, answer_id, message, question_hash)
SELECT q.user_id, 'reply', NEW.user_id, NEW.answer_id,
       LEFT(CONCAT(u.first_name, ' answered your question: ', q.title), 255),
       q.question_hash
FROM questions q
JOIN users u ON u.user_id = NEW.user_id
WHERE q.question_id = NEW.question_id;
-- ===== END : reply notification trigger =====


-- ===== START : like notification (insert) =====
CREATE TRIGGER trg_notify_answer_like
AFTER INSERT ON answer_reactions
FOR EACH ROW
INSERT INTO notifications (user_id, type, actor_id, answer_id, message, question_hash)
SELECT a.user_id, 'like', NEW.user_id, a.answer_id,
       LEFT(CONCAT(u.first_name, ' liked your answer on: ', q.title), 255),
       q.question_hash
FROM answers a
JOIN questions q ON q.question_id = a.question_id
JOIN users u ON u.user_id = NEW.user_id
WHERE a.answer_id = NEW.answer_id
  AND NEW.reaction = 'like'
  AND a.user_id <> NEW.user_id
  AND NOT EXISTS (
    SELECT 1 FROM notifications n
    WHERE n.user_id = a.user_id AND n.type = 'like'
      AND n.actor_id = NEW.user_id AND n.answer_id = a.answer_id
      AND n.is_read = 0
  );
-- ===== END : like notification (insert) =====


-- ===== START : like notification (update) =====
CREATE TRIGGER trg_notify_answer_like_update
AFTER UPDATE ON answer_reactions
FOR EACH ROW
INSERT INTO notifications (user_id, type, actor_id, answer_id, message, question_hash)
SELECT a.user_id, 'like', NEW.user_id, a.answer_id,
       LEFT(CONCAT(u.first_name, ' liked your answer on: ', q.title), 255),
       q.question_hash
FROM answers a
JOIN questions q ON q.question_id = a.question_id
JOIN users u ON u.user_id = NEW.user_id
WHERE a.answer_id = NEW.answer_id
  AND NEW.reaction = 'like'
  AND OLD.reaction <> 'like'
  AND a.user_id <> NEW.user_id
  AND NOT EXISTS (
    SELECT 1 FROM notifications n
    WHERE n.user_id = a.user_id AND n.type = 'like'
      AND n.actor_id = NEW.user_id AND n.answer_id = a.answer_id
      AND n.is_read = 0
  );
-- ===== END : like notification (update) =====


-- ===== START : question like notification (insert) =====
CREATE TRIGGER trg_notify_question_like
AFTER INSERT ON question_likes
FOR EACH ROW
INSERT INTO notifications (user_id, type, actor_id, answer_id, message, question_hash)
SELECT q.user_id, 'question_like', NEW.user_id, NULL,
       LEFT(CONCAT(u.first_name, ' liked your question: ', q.title), 255),
       q.question_hash
FROM questions q
JOIN users u ON u.user_id = NEW.user_id
WHERE q.question_id = NEW.question_id
  AND q.user_id <> NEW.user_id
  AND NOT EXISTS (
    SELECT 1 FROM notifications n
    WHERE n.user_id = q.user_id AND n.type = 'question_like'
      AND n.actor_id = NEW.user_id
      AND n.question_hash COLLATE utf8mb4_unicode_ci = q.question_hash COLLATE utf8mb4_unicode_ci
      AND n.is_read = 0
  );
-- ===== END : question like notification (insert) =====


-- ===== START : answer marked as solution notification (update) =====
CREATE TRIGGER trg_notify_answer_solution
AFTER UPDATE ON answers
FOR EACH ROW
INSERT INTO notifications (user_id, type, actor_id, answer_id, message, question_hash)
SELECT NEW.user_id, 'solution', q.user_id, NEW.answer_id,
       LEFT(CONCAT(u.first_name, ' marked your answer as the solution on: ', q.title), 255),
       q.question_hash
FROM questions q
JOIN users u ON u.user_id = q.user_id
WHERE q.question_id = NEW.question_id
  AND NEW.is_accepted = 1
  AND COALESCE(OLD.is_accepted, 0) = 0
  AND NEW.user_id <> q.user_id
  AND NOT EXISTS (
    SELECT 1 FROM notifications n
    WHERE n.user_id = NEW.user_id AND n.type = 'solution'
      AND n.actor_id = q.user_id AND n.answer_id = NEW.answer_id
      AND n.is_read = 0
  );
-- ===== END : answer marked as solution notification (update) =====