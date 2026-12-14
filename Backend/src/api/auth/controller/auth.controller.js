import { StatusCodes } from 'http-status-codes';
import {
  registerService,
  loginService,
  forgotPasswordService,
  resetPasswordService,
  googleLoginService,
  getGoogleAuthConfigService,
  createGoogleOAuthRedirectUrl,
  verifyGoogleOAuthState,
} from '../service/auth.service.js';

const getFrontendBaseUrl = () =>
  (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');

const getGoogleCallbackUrl = req => {
  if (process.env.GOOGLE_CALLBACK_URL?.trim()) {
    return process.env.GOOGLE_CALLBACK_URL.trim();
  }
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol = forwardedProto || req.protocol || 'http';
  return `${protocol}://${req.get('host')}/api/auth/google/callback`;
};

/**
 * Handles user registration requests.
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next function.
 * @returns {Promise<void>}
 */
export const registerController = async (req, res, next) => {
  try {
    const { firstName, lastName, email, password } = req.body;

    const newUser = await registerService({
      firstName,
      lastName,
      email,
      password,
    });

    res.status(StatusCodes.CREATED).json({
      success: true,
      message: 'User registered successfully.',
      user: newUser,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles user login requests.
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next function.
 * @returns {Promise<void>}
 */
export const loginController = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const authResult = await loginService({ email, password });

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Login successful.',
      user: authResult.user,
      token: authResult.token,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles password reset requests.
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next function.
 * @returns {Promise<void>}
 */
export const forgotPasswordController = async (req, res, next) => {
  try {
    const { email } = req.body;
    const result = await forgotPasswordService({ email });

    res.status(StatusCodes.OK).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles completing password reset with new password.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export const resetPasswordController = async (req, res, next) => {
  try {
    const { token, newPassword } = req.body;
    const result = await resetPasswordService({ token, newPassword });

    res.status(StatusCodes.OK).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Returns public Google OAuth configuration for the login page.
 */
export const googleConfigController = (req, res) => {
  const config = getGoogleAuthConfigService();
  res.status(StatusCodes.OK).json({
    success: true,
    ...config,
  });
};

/**
 * Handles Google OAuth sign-in requests (ID token credential, accessToken, or auth code).
 */
export const googleLoginController = async (req, res, next) => {
  try {
    const { credential, accessToken, code, redirectUri } = req.body;

    const authResult = await googleLoginService({
      credential,
      accessToken,
      code,
      redirectUri,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Google sign-in successful.',
      user: authResult.user,
      token: authResult.token,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Initiates a full-page Google OAuth 2.0 redirect flow.
 */
export const googleRedirectController = (req, res, next) => {
  try {
    const callbackUrl = getGoogleCallbackUrl(req);
    const from = typeof req.query.from === 'string' ? req.query.from : '/dashboard';
    const redirectUrl = createGoogleOAuthRedirectUrl({ callbackUrl, from });
    res.redirect(redirectUrl);
  } catch (error) {
    next(error);
  }
};

/**
 * Handles the Google OAuth 2.0 authorization callback and redirects back to the frontend.
 */
export const googleCallbackController = async (req, res) => {
  const frontendAuthUrl = `${getFrontendBaseUrl()}/auth`;
  const { code, state, error: oauthError, error_description: oauthErrorDesc } =
    req.query;

  if (oauthError) {
    const message =
      oauthErrorDesc || 'Google sign-in was cancelled or denied.';
    return res.redirect(
      `${frontendAuthUrl}?google_error=${encodeURIComponent(message)}`
    );
  }

  try {
    const { from } = verifyGoogleOAuthState(state);
    const callbackUrl = getGoogleCallbackUrl(req);
    const authResult = await googleLoginService({
      code,
      redirectUri: callbackUrl,
    });

    const hashParams = new URLSearchParams({
      google_token: authResult.token,
      from,
    });
    return res.redirect(`${frontendAuthUrl}#${hashParams.toString()}`);
  } catch (error) {
    const message = error?.message || 'Google sign-in failed.';
    return res.redirect(
      `${frontendAuthUrl}?google_error=${encodeURIComponent(message)}`
    );
  }
};
