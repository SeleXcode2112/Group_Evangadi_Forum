import express from 'express';
import {
  registerController,
  loginController,
  forgotPasswordController,
  resetPasswordController,
  googleConfigController,
  googleLoginController,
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
 * @desc Authenticate or register a user via Google OAuth or local Gmail picker
 * @access Public
 */
router.post('/google', googleLoginValidation, googleLoginController);

export default router;
