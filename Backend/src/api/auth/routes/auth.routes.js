import express from 'express';
import {
  registerController,
  loginController,
  forgotPasswordController,
  resetPasswordController,
  googleConfigController,
  googleLoginController,
  googleRedirectController,
  googleCallbackController,
} from '../controller/auth.controller.js';
import {
  registerValidation,
  loginValidation,
  forgotPasswordValidation,
  resetPasswordValidation,
  googleLoginValidation,
} from '../validations/auth.validation.js';

const router = express.Router();

/**
 * @route POST /api/auth/register
 * @desc Register a new user
 * @access Public
 */
router.post('/register', registerValidation, registerController);

/**
 * @route POST /api/auth/login
 * @desc Authenticate user and get token
 * @access Public
 */
router.post('/login', loginValidation, loginController);

/**
 * @route POST /api/auth/forgot-password
 * @desc Request a password reset link
 * @access Public
 */
router.post(
  '/forgot-password',
  forgotPasswordValidation,
  forgotPasswordController
);

/**
 * @route POST /api/auth/reset-password
 * @desc Set a new password using reset token
 * @access Public
 */
router.post(
  '/reset-password',
  resetPasswordValidation,
  resetPasswordController
);

/**
 * @route GET /api/auth/google/config
 * @desc Get public Google OAuth configuration
 * @access Public
 */
router.get('/google/config', googleConfigController);

/**
 * @route POST /api/auth/google
 * @desc Authenticate or register a user via Google OAuth (credential, accessToken, or code)
 * @access Public
 */
router.post('/google', googleLoginValidation, googleLoginController);

/**
 * @route GET /api/auth/google/redirect
 * @desc Redirect user to Google OAuth 2.0 consent screen
 * @access Public
 */
router.get('/google/redirect', googleRedirectController);

/**
 * @route GET /api/auth/google/callback
 * @desc Handle Google OAuth 2.0 callback and redirect to frontend
 * @access Public
 */
router.get('/google/callback', googleCallbackController);

export default router;
