/**
 * Authentication service handling user registration, credential verification,
 * and JWT session generation.
 *
 * Security choices:
 * - Passwords are salted and hashed using bcrypt (10 rounds) to protect against rainbow table attacks.
 * - Emails are trimmed and lowercased before lookup/insert to avoid duplicate accounts with varying casing.
 * - Queries use parameterized placeholders to prevent SQL injection.
 * - Credential checks use bcrypt.compare for constant-time hash comparisons, mitigating timing attacks.
 *
 * Future improvement: Add rate limiting for login attempts and refresh token rotation.
 */

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { safeExecute } from '../../../../db/config.js';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnauthenticatedError,
} from '../../../utils/errors/index.js';
import { sendResetPasswordEmail } from '../../../services/email/email.service.js';

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1d';

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

const normalizeEmail = email => email.trim().toLowerCase();

/**
 * Checks if a user exists by email.
 *
 * @param {string} email - The email to check.
 * @returns {Promise<boolean>} True if the user exists, false otherwise.
 */
export const checkUserExists = async email => {
  const normalizedEmail = normalizeEmail(email);
  const sql = 'SELECT user_id FROM users WHERE email = ? LIMIT 1';
  const rows = await safeExecute(sql, [normalizedEmail]);
  return rows.length > 0;
};

/**
 * Registers a new user.
 * Hashes the plain-text password with bcrypt before database insertion,
 * handles duplicate key errors gracefully, and returns the sanitized user record.
 *
 * @param {Object} userData - { firstName, lastName, email, password }
 * @returns {Promise<Object>} Created user object
 */
export const registerService = async ({
  firstName,
  lastName,
  email,
  password,
}) => {
  const normalizedEmail = normalizeEmail(email);

  const userExists = await checkUserExists(normalizedEmail);
  if (userExists) {
    throw new BadRequestError('User already exists with this email.');
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  const sql =
    'INSERT INTO users (first_name, last_name, email, password_hash) VALUES (?, ?, ?, ?)';
  let result;
  try {
    result = await safeExecute(sql, [
      firstName,
      lastName,
      normalizedEmail,
      hashedPassword,
    ]);
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      throw new BadRequestError('User already exists with this email.');
    }
    throw error;
  }

  return {
    id: result.insertId,
    firstName,
    lastName,
    email: normalizedEmail,
  };
};

/**
 * Authenticates a user with email and password.
 * Verifies credentials against the stored password hash and returns a signed JWT.
 *
 * @param {Object} credentials - { email, password }
 * @returns {Promise<Object>} { user, token }
 */
export const loginService = async ({ email, password }) => {
  const normalizedEmail = normalizeEmail(email);

  const sql =
    'SELECT user_id, first_name, last_name, email, password_hash, role, is_suspended FROM users WHERE email = ? LIMIT 1';
  const rows = await safeExecute(sql, [normalizedEmail]);

  if (rows.length === 0) {
    throw new UnauthenticatedError('Invalid email or password');
  }

  const user = rows[0];

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new UnauthenticatedError('Invalid email or password');
  }

  // Checked only after the password matches, so suspension status is never
  // revealed to someone who does not know the password.
  if (Number(user.is_suspended) === 1) {
    throw new ForbiddenError(
      'Your account has been suspended. Please contact the forum staff.'
    );
  }

  const payload = {
    id: user.user_id,
    firstName: user.first_name,
    lastName: user.last_name,
  };

  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

  return {
    user: {
      id: user.user_id,
      firstName: user.first_name,
      lastName: user.last_name,
      email: user.email,
      role: user.role || 'user',
    },
    token,
  };
};

/**
 * Handles password reset request for a given email address.
 * Generates a short-lived signed JWT reset token (15 mins) and dispatches the email.
 *
 * @param {Object} params - { email }
 * @returns {Promise<{ success: boolean, message: string }>}
 */
export const forgotPasswordService = async ({ email }) => {
  const normalizedEmail = normalizeEmail(email);

  const [user] = await safeExecute(
    'SELECT user_id, email, first_name FROM users WHERE email = ? LIMIT 1',
    [normalizedEmail]
  );

  if (!user) {
    throw new NotFoundError('No user found with this email address.');
  }

  // 15-minute expiration for password reset security
  const resetToken = jwt.sign(
    { userId: user.user_id, email: user.email, type: 'reset_password' },
    JWT_SECRET,
    { expiresIn: '15m' }
  );

  await sendResetPasswordEmail({ to: user.email, resetToken });

  return {
    success: true,
    message: 'Password reset link has been sent successfully.',
  };
};

/**
 * Resets the user's password after verifying the JWT reset token.
 *
 * @param {Object} params - { token, newPassword }
 * @returns {Promise<{ success: boolean, message: string }>}
 */
export const resetPasswordService = async ({ token, newPassword }) => {
  if (!token) {
    throw new BadRequestError('Reset token is required.');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    throw new BadRequestError('Password reset link is invalid or has expired.');
  }

  if (decoded.type !== 'reset_password' || !decoded.userId) {
    throw new BadRequestError('Invalid reset token.');
  }

  // Hash the new password with bcrypt
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(newPassword, salt);

  await safeExecute(
    'UPDATE users SET password_hash = ? WHERE user_id = ?',
    [hashedPassword, decoded.userId]
  );

  return {
    success: true,
    message: 'Password has been updated successfully.',
  };
};
