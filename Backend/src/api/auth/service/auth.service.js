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

import crypto from 'crypto';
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
// changed start
const generateUserId = async () => {
  await safeExecute(
    `
    CREATE TABLE IF NOT EXISTS user_id_sequence (
      id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY
    )
  `,
    [],
  );

  await safeExecute(
    `INSERT IGNORE INTO user_id_sequence (id)
     SELECT MAX(user_id) FROM users`,
    [],
  );

  const result = await safeExecute(
    `INSERT INTO user_id_sequence () VALUES ()`,
    [],
  );

  return Number(result.insertId);
};
// changed end

const buildAuthSessionResponse = user => {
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
      avatar: user.avatar || null,
      role: user.role || 'user',
    },
    token,
  };
};

const capitalizeNamePart = value => {
  const cleaned = String(value || '').replace(/[^a-zA-Z0-9]/g, '').trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
};

const deriveNamesFromEmail = email => {
  const localPart = normalizeEmail(email).split('@')[0] || 'google.user';
  const parts = localPart
    .split(/[._-]+/)
    .map(capitalizeNamePart)
    .filter(Boolean);

  return {
    firstName: (parts[0] || 'Google').slice(0, 50),
    lastName: (parts.slice(1).join(' ') || 'User').slice(0, 50),
  };
};

const isLocalGoogleAuthAllowed = () => {
  if (process.env.ALLOW_LOCAL_GOOGLE_AUTH === 'true') return true;
  return !process.env.GOOGLE_CLIENT_ID && process.env.NODE_ENV !== 'production';
};

const fetchGoogleProfileFromCredential = async credential => {
  const response = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
  );

  if (!response.ok) {
    throw new UnauthenticatedError('Invalid or expired Google credential.');
  }

  const data = await response.json();
  const configuredClientId = process.env.GOOGLE_CLIENT_ID;
  if (configuredClientId && data.aud !== configuredClientId) {
    throw new UnauthenticatedError('Google token audience mismatch.');
  }

  const isVerified =
    data.email_verified === true || data.email_verified === 'true';
  if (!data.email || !isVerified) {
    throw new UnauthenticatedError('Google account email is not verified.');
  }

  return {
    email: normalizeEmail(data.email),
    firstName: data.given_name,
    lastName: data.family_name,
    avatar: data.picture || null,
  };
};

const fetchGoogleProfileFromAccessToken = async accessToken => {
  const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new UnauthenticatedError('Invalid or expired Google access token.');
  }

  const data = await response.json();
  if (!data.email || data.email_verified === false) {
    throw new UnauthenticatedError('Google account email is not verified.');
  }

  return {
    email: normalizeEmail(data.email),
    firstName: data.given_name,
    lastName: data.family_name,
    avatar: data.picture || null,
  };
};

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

  // const sql =
  //   'INSERT INTO users (first_name, last_name, email, password_hash) VALUES (?, ?, ?, ?)';
  // let result;
  // try {
  //   result = await safeExecute(sql, [
  //     firstName,
  //     lastName,
  //     normalizedEmail,
  //     hashedPassword,
  //   ]);
  // } catch (error) {
  //   if (error?.code === 'ER_DUP_ENTRY') {
  //     throw new BadRequestError('User already exists with this email.');
  //   }
  //   throw error;
  // }

  // return {
  //   id: result.insertId,
  //   firstName,
  //   lastName,
  //   email: normalizedEmail,
  // };

  const userId = await generateUserId();

  const sql =
    "INSERT INTO users (user_id, first_name, last_name, email, password_hash) VALUES (?, ?, ?, ?, ?)";

  try {
    await safeExecute(sql, [
      userId,
      firstName,
      lastName,
      normalizedEmail,
      hashedPassword,
    ]);
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      throw new BadRequestError("User already exists with this email.");
    }
    throw error;
  }

  return {
    id: userId,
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
    'SELECT user_id, first_name, last_name, email, avatar, password_hash, role, is_suspended FROM users WHERE email = ? LIMIT 1';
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

  return buildAuthSessionResponse(user);
};

/**
 * Returns public Google OAuth availability for the frontend login page.
 *
 * @returns {{ googleOAuthEnabled: boolean, clientId: string | null, localFallbackEnabled: boolean }}
 */
export const getGoogleAuthConfigService = () => {
  const clientId = process.env.GOOGLE_CLIENT_ID || null;
  return {
    googleOAuthEnabled: Boolean(clientId),
    clientId,
    localFallbackEnabled: isLocalGoogleAuthAllowed(),
  };
};

/**
 * Authenticates or provisions a user via Google OAuth (ID token / access token)
 * or local Gmail/Google account picker fallback in development when GOOGLE_CLIENT_ID is unset.
 *
 * @param {Object} params
 * @returns {Promise<{ user: Object, token: string }>}
 */
export const googleLoginService = async ({
  credential,
  accessToken,
  mode,
  email,
  password,
  firstName,
  lastName,
  avatar,
}) => {
  let profile;
  let requirePasswordCheck = false;

  if (credential) {
    profile = await fetchGoogleProfileFromCredential(credential);
  } else if (accessToken) {
    profile = await fetchGoogleProfileFromAccessToken(accessToken);
  } else if (mode === 'local') {
    if (!isLocalGoogleAuthAllowed()) {
      throw new BadRequestError(
        'Direct Google OAuth verification is required in this environment.'
      );
    }
    if (!email) {
      throw new BadRequestError('A valid Gmail address is required.');
    }
    if (!password || typeof password !== 'string' || !password.trim()) {
      throw new BadRequestError('Password is required.');
    }
    requirePasswordCheck = true;
    const normalized = normalizeEmail(email);
    const derived = deriveNamesFromEmail(normalized);
    profile = {
      email: normalized,
      firstName: (firstName || '').trim() || derived.firstName,
      lastName: (lastName || '').trim() || derived.lastName,
      avatar: avatar || null,
    };
  } else {
    throw new BadRequestError('Google authentication details are required.');
  }

  const normalizedEmail = normalizeEmail(profile.email);
  const derivedNames = deriveNamesFromEmail(normalizedEmail);
  const resolvedFirstName = (profile.firstName || derivedNames.firstName)
    .trim()
    .slice(0, 50);
  const resolvedLastName = (profile.lastName || derivedNames.lastName)
    .trim()
    .slice(0, 50);
  const resolvedAvatar = profile.avatar
    ? String(profile.avatar).slice(0, 1024)
    : null;

  const findSql =
    'SELECT user_id, first_name, last_name, email, avatar, password_hash, role, is_suspended FROM users WHERE email = ? LIMIT 1';
  let rows = await safeExecute(findSql, [normalizedEmail]);

  if (rows.length > 0) {
    const existingUser = rows[0];

    if (requirePasswordCheck) {
      const isMatch = await bcrypt.compare(
        password,
        existingUser.password_hash
      );
      if (!isMatch) {
        throw new UnauthenticatedError('Invalid email or password');
      }
    }

    if (Number(existingUser.is_suspended) === 1) {
      throw new ForbiddenError(
        'Your account has been suspended. Please contact the forum staff.'
      );
    }

    if (!existingUser.avatar && resolvedAvatar) {
      await safeExecute('UPDATE users SET avatar = ? WHERE user_id = ?', [
        resolvedAvatar,
        existingUser.user_id,
      ]);
      existingUser.avatar = resolvedAvatar;
    }

    return buildAuthSessionResponse(existingUser);
  }

  if (requirePasswordCheck && password.length < 6) {
    throw new BadRequestError('Password must be at least 6 characters long.');
  }

  // Use the user-provided password in local Gmail mode, or an unguessable secret for verified OAuth tokens.
  const passwordPlain = requirePasswordCheck
    ? password
    : crypto.randomBytes(32).toString('hex');
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(passwordPlain, salt);

  try {
    // const insertResult = await safeExecute(
    //   'INSERT INTO users (first_name, last_name, email, avatar, password_hash) VALUES (?, ?, ?, ?, ?)',
    //   [
    //     resolvedFirstName,
    //     resolvedLastName,
    //     normalizedEmail,
    //     resolvedAvatar,
    //     hashedPassword,
    //   ]
    // );

    // return buildAuthSessionResponse({
    //   user_id: insertResult.insertId,
    //   first_name: resolvedFirstName,
    //   last_name: resolvedLastName,
    //   email: normalizedEmail,
    //   avatar: resolvedAvatar,
    //   role: 'user',
    // });

    const userId = await generateUserId();

    await safeExecute(
      "INSERT INTO users (user_id, first_name, last_name, email, avatar, password_hash) VALUES (?, ?, ?, ?, ?, ?)",
      [
        userId,
        resolvedFirstName,
        resolvedLastName,
        normalizedEmail,
        resolvedAvatar,
        hashedPassword,
      ],
    );

    return buildAuthSessionResponse({
      user_id: userId,
      first_name: resolvedFirstName,
      last_name: resolvedLastName,
      email: normalizedEmail,
      avatar: resolvedAvatar,
      role: "user",
    });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      rows = await safeExecute(findSql, [normalizedEmail]);
      if (rows.length > 0) {
        if (Number(rows[0].is_suspended) === 1) {
          throw new ForbiddenError(
            'Your account has been suspended. Please contact the forum staff.'
          );
        }
        return buildAuthSessionResponse(rows[0]);
      }
    }
    throw error;
  }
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
