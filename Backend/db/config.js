import dotenv from 'dotenv';
dotenv.config();
import mysql from 'mysql2/promise';

const dbHost = process.env.DB_HOST || "localhost";
const isLocalDbHost =
  dbHost === "localhost" || dbHost === "127.0.0.1" || dbHost === "::1";
const useSsl = process.env.DB_SSL === "true";
const allowPublicKeyRetrieval =
  process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== undefined
    ? process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === "true"
    : isLocalDbHost && !useSsl;

// Database connection pool
export const db = mysql.createPool({
  host: dbHost,
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
  user: process.env.DB_USER || "forumAdmin",
  password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
  database: process.env.DB_NAME || "forum",
  allowPublicKeyRetrieval,
  ...(useSsl
    ? {
        ssl: {
          rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
        },
      }
    : {}),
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

    // 3. Ensure `answer_comments` table exists for follow-up replies
   
await db.execute(
  `CREATE TABLE IF NOT EXISTS answer_comments (
    comment_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    answer_id INT NOT NULL,
    user_id INT NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (answer_id) REFERENCES answers(answer_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_answer_comments_answer_id (answer_id),
    INDEX idx_answer_comments_user_id (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
);


    // 4. Ensure `question_bookmarks` table exists for saved threads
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

    // 5. Ensure `question_views` table exists for unique authenticated user view tracking
    await db.execute(
      `CREATE TABLE IF NOT EXISTS question_views (
        user_id INT NOT NULL,
        question_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, question_id),
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
        FOREIGN KEY (question_id) REFERENCES questions(question_id) ON DELETE CASCADE,
        INDEX idx_question_views_question_id (question_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );

    // 6. Ensure admin role + suspension columns exist on users table
    const [roleCols] = await db.execute(`SHOW COLUMNS FROM users LIKE 'role'`);
    if (!roleCols || roleCols.length === 0) {
      await db.execute(
        `ALTER TABLE users ADD COLUMN role ENUM('user', 'moderator', 'super_admin') NOT NULL DEFAULT 'user' AFTER reputation`
      );
      console.log('Added role column to users table.');
    }

    const [suspendCols] = await db.execute(
      `SHOW COLUMNS FROM users LIKE 'is_suspended'`
    );
    if (!suspendCols || suspendCols.length === 0) {
      await db.execute(
        `ALTER TABLE users ADD COLUMN is_suspended BOOLEAN NOT NULL DEFAULT FALSE AFTER role`
      );
      console.log('Added is_suspended column to users table.');
    }

    // 7. Ensure `admin_audit_log` table exists for traceable staff actions
    await db.execute(
      `CREATE TABLE IF NOT EXISTS admin_audit_log (
        log_id BIGINT AUTO_INCREMENT PRIMARY KEY,
        actor_id INT NULL,
        action VARCHAR(50) NOT NULL,
        target_type VARCHAR(20) NOT NULL,
        target_id INT NOT NULL,
        details JSON NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (actor_id) REFERENCES users(user_id) ON DELETE SET NULL,
        INDEX idx_admin_audit_log_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );

    // 8. Ensure `users.avatar` supports persistent base64 data URLs (MEDIUMTEXT)
    const [avatarCols] = await db.execute(
      `SHOW COLUMNS FROM users LIKE 'avatar'`
    );
    if (
      avatarCols &&
      avatarCols.length > 0 &&
      !/mediumtext|longtext/i.test(String(avatarCols[0].Type || ""))
    ) {
      await db.execute(
        `ALTER TABLE users MODIFY COLUMN avatar MEDIUMTEXT NULL`
      );
      console.log('Upgraded users.avatar column to MEDIUMTEXT.');
    }

    // 9. Reconcile users.reputation with accepted answers (+15 each)
    await db.execute(
      `UPDATE users u
       SET u.reputation = COALESCE((
         SELECT COUNT(*) * 15
         FROM answers a
         WHERE a.user_id = u.user_id AND COALESCE(a.is_accepted, 0) = 1
       ), 0)`
    );
  } catch (err) {
    console.error('Schema migration check error:', err.message);
  }
};
