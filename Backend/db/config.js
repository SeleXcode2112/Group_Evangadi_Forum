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
  } catch (err) {
    console.error('Schema migration check error:', err.message);
  }
};
