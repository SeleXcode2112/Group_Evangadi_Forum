import dotenv from 'dotenv';
dotenv.config();
import mysql from 'mysql2/promise';

// Database connection pool
export const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
  user: process.env.DB_USER || "forumAdmin",
  password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
  database: process.env.DB_NAME || "forum",
});

const ensureParams = params => {
  if (params === undefined || params === null) {
    throw new Error('SQL parameters are required');
  }
  const isArray = Array.isArray(params);
  const isObject = !isArray && typeof params === 'object';
  if (!isArray && !isObject) {
    throw new Error('SQL parameters must be an array or object');
  }
};

export const safeExecute = async (sql, params) => {
  if (typeof sql !== 'string' || sql.trim().length === 0) {
    throw new Error('SQL query must be a non-empty string');
  }
  ensureParams(params);
  const [result] = await db.execute(sql, params);
  return result;
};

// Auto-migration helper for schema upgrades
export const runSchemaMigrations = async () => {
  try {
    // 1. Ensure `is_accepted` column exists on answers table
    const [answerCols] = await db.execute(
      `SHOW COLUMNS FROM answers LIKE 'is_accepted'`
    );
    if (!answerCols || answerCols.length === 0) {
      await db.execute(
        `ALTER TABLE answers ADD COLUMN is_accepted BOOLEAN DEFAULT FALSE AFTER content`
      );
      console.log('Added is_accepted column to answers table.');
    }

    // 2. Ensure `reputation` column exists on users table
    const [userCols] = await db.execute(
      `SHOW COLUMNS FROM users LIKE 'reputation'`
    );
    if (!userCols || userCols.length === 0) {
      await db.execute(
        `ALTER TABLE users ADD COLUMN reputation INT DEFAULT 0 AFTER password_hash`
      );
      console.log('Added reputation column to users table.');
    }

    // 3. Ensure `views` column exists on questions table
    const [viewCols] = await db.execute(
      `SHOW COLUMNS FROM questions LIKE 'views'`
    );
    if (!viewCols || viewCols.length === 0) {
      await db.execute(
        `ALTER TABLE questions ADD COLUMN views INT DEFAULT 0 AFTER content`
      );
      console.log('Added views column to questions table.');
    }

    // 4. Ensure `tags` column exists on questions table
    const [tagCols] = await db.execute(
      `SHOW COLUMNS FROM questions LIKE 'tags'`
    );
    if (!tagCols || tagCols.length === 0) {
      await db.execute(
        `ALTER TABLE questions ADD COLUMN tags VARCHAR(255) DEFAULT '' AFTER content`
      );
      console.log('Added tags column to questions table.');
    }

    // 5. Ensure `bounty` column exists on questions table
    const [bountyCols] = await db.execute(
      `SHOW COLUMNS FROM questions LIKE 'bounty'`
    );
    if (!bountyCols || bountyCols.length === 0) {
      await db.execute(
        `ALTER TABLE questions ADD COLUMN bounty INT DEFAULT 0 AFTER views`
      );
      console.log('Added bounty column to questions table.');
    }

    // 6. Ensure `answer_comments` table exists for follow-up replies
    await db.execute(
      `CREATE TABLE IF NOT EXISTS answer_comments (
        comment_id INT AUTO_INCREMENT PRIMARY KEY,
        answer_id INT NOT NULL,
        user_id INT NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (answer_id) REFERENCES answers(answer_id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
        INDEX idx_answer_comments_answer_id (answer_id),
        INDEX idx_answer_comments_user_id (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );

    // 7. Ensure `question_bookmarks` table exists for saved threads
    await db.execute(
      `CREATE TABLE IF NOT EXISTS question_bookmarks (
        user_id INT NOT NULL,
        question_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, question_id),
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
        FOREIGN KEY (question_id) REFERENCES questions(question_id) ON DELETE CASCADE,
        INDEX idx_question_bookmarks_user_id (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );
  } catch (err) {
    console.error('Schema migration check error:', err.message);
  }
};
