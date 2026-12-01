



//  run this SQL in your MySQL database to create the notifications table
`
DROP TABLE IF EXISTS notifications;

CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  message VARCHAR(255) NOT NULL,
  question_hash VARCHAR(16) NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);
`;
// ===== END by RG: notifications table =====

 
 `
DROP TRIGGER IF EXISTS trg_notify_new_answer;

CREATE TRIGGER trg_notify_new_answer
AFTER INSERT ON answers
FOR EACH ROW
INSERT INTO notifications (user_id, message, question_hash)
SELECT q.user_id,
       LEFT(CONCAT(u.first_name, ' answered your question: ', q.title), 255),
       q.question_hash
FROM questions q
JOIN users u ON u.user_id = NEW.user_id
WHERE q.question_id = NEW.question_id;
`;
// ===== END by RG: notification trigger =====