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

const GOOGLE_VALID_ISSUERS = new Set([
  'accounts.google.com',
  'https://accounts.google.com',
]);

const getConfiguredGoogleClientIds = () =>
  String(process.env.GOOGLE_CLIENT_ID || '')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);

const getPrimaryGoogleClientId = () => getConfiguredGoogleClientIds()[0] || null;

const fetchGoogleProfileFromCredential = async credential => {
  const response = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
  );

  if (!response.ok) {
    throw new UnauthenticatedError('Invalid or expired Google credential.');
  }

  const data = await response.json();

  if (data.iss && !GOOGLE_VALID_ISSUERS.has(data.iss)) {
    throw new UnauthenticatedError('Invalid Google token issuer.');
  }

  if (data.exp && Number(data.exp) * 1000 <= Date.now()) {
    throw new UnauthenticatedError('Google credential has expired.');
  }

  const configuredClientIds = getConfiguredGoogleClientIds();
  if (
    configuredClientIds.length > 0 &&
    !configuredClientIds.includes(data.aud)
  ) {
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

const exchangeGoogleCodeForProfile = async ({ code, redirectUri }) => {
  const clientId = getPrimaryGoogleClientId();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();

  if (!clientId || !clientSecret) {
    throw new BadRequestError(
      'Google OAuth authorization code exchange requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.'
    );
  }

  const params = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri || 'postmessage',
    grant_type: 'authorization_code',
  });

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!tokenResponse.ok) {
    throw new UnauthenticatedError(
      'Failed to exchange Google authorization code.'
    );
  }

  const tokenData = await tokenResponse.json();
  if (tokenData.id_token) {
    return fetchGoogleProfileFromCredential(tokenData.id_token);
  }
  if (tokenData.access_token) {
    return fetchGoogleProfileFromAccessToken(tokenData.access_token);
  }

  throw new UnauthenticatedError(
    'Google OAuth token response did not include user credentials.'
  );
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
 * @returns {{ googleOAuthEnabled: boolean, clientId: string | null, oauthRedirectEnabled: boolean, localFallbackEnabled: boolean }}
 */
export const getGoogleAuthConfigService = () => {
  const clientId = getPrimaryGoogleClientId();
  const hasSecret = Boolean((process.env.GOOGLE_CLIENT_SECRET || '').trim());
  return {
    googleOAuthEnabled: Boolean(clientId),
    clientId,
    oauthRedirectEnabled: Boolean(clientId && hasSecret),
    localFallbackEnabled: false,
  };
};

/**
 * Builds the Google OAuth 2.0 authorization URL for full-page redirect sign-in.
 *
 * @param {Object} params - { callbackUrl, from }
 * @returns {string}
 */
export const createGoogleOAuthRedirectUrl = ({
  callbackUrl,
  from = '/dashboard',
}) => {
  const clientId = getPrimaryGoogleClientId();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();

  if (!clientId || !clientSecret) {
    throw new BadRequestError(
      'Google OAuth redirect sign-in requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.'
    );
  }

  const safeFrom =
    typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')
      ? from
      : '/dashboard';

  const state = jwt.sign(
    {
      type: 'google_oauth_state',
      from: safeFrom,
      nonce: crypto.randomBytes(16).toString('hex'),
    },
    JWT_SECRET,
    { expiresIn: '10m' }
  );

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', callbackUrl);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('access_type', 'online');
  authUrl.searchParams.set('prompt', 'select_account');
  authUrl.searchParams.set('state', state);

  return authUrl.toString();
};

/**
 * Verifies the signed OAuth state token returned from Google's callback.
 *
 * @param {string} state
 * @returns {{ from: string }}
 */
export const verifyGoogleOAuthState = state => {
  if (!state) {
    throw new UnauthenticatedError('Missing Google OAuth state parameter.');
  }

  let decoded;
  try {
    decoded = jwt.verify(state, JWT_SECRET);
  } catch {
    throw new UnauthenticatedError('Invalid or expired Google OAuth state.');
  }

  if (decoded?.type !== 'google_oauth_state') {
    throw new UnauthenticatedError('Invalid Google OAuth state.');
  }

  const safeFrom =
    typeof decoded.from === 'string' &&
    decoded.from.startsWith('/') &&
    !decoded.from.startsWith('//')
      ? decoded.from
      : '/dashboard';

  return { from: safeFrom };
};

/**
 * Authenticates or provisions a user from a verified Google OAuth profile.
 *
 * @param {Object} profile - Verified { email, firstName, lastName, avatar }
 * @returns {Promise<{ user: Object, token: string }>}
 */
const provisionOrLoginGoogleUser = async profile => {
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

  // OAuth accounts receive an unguessable random secret as their placeholder password hash.
  const passwordPlain = crypto.randomBytes(32).toString('hex');
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(passwordPlain, salt);

  try {
    const insertResult = await safeExecute(
      'INSERT INTO users (first_name, last_name, email, avatar, password_hash) VALUES (?, ?, ?, ?, ?)',
      [
        resolvedFirstName,
        resolvedLastName,
        normalizedEmail,
        resolvedAvatar,
        hashedPassword,
      ]
    );

    return buildAuthSessionResponse({
      user_id: insertResult.insertId,
      first_name: resolvedFirstName,
      last_name: resolvedLastName,
      email: normalizedEmail,
      avatar: resolvedAvatar,
      role: 'user',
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
 * Authenticates or provisions a user via real Google OAuth
 * (ID token credential, OAuth2 access token, or authorization code).
 *
 * @param {Object} params - { credential?, accessToken?, code?, redirectUri? }
 * @returns {Promise<{ user: Object, token: string }>}
 */
export const googleLoginService = async ({
  credential,
  accessToken,
  code,
  redirectUri,
}) => {
  let profile;

  if (credential) {
    profile = await fetchGoogleProfileFromCredential(credential);
  } else if (accessToken) {
    profile = await fetchGoogleProfileFromAccessToken(accessToken);
  } else if (code) {
    profile = await exchangeGoogleCodeForProfile({ code, redirectUri });
  } else {
    throw new BadRequestError(
      'A valid Google OAuth credential, accessToken, or authorization code is required.'
    );
  }

  return provisionOrLoginGoogleUser(profile);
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
