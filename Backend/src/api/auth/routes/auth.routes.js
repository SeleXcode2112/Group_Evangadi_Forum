import express from 'express';
import {
  registerController,
  loginController,
  forgotPasswordController,
  resetPasswordController,
} from '../controller/auth.controller.js';
import {
  registerValidation,
  loginValidation,
  forgotPasswordValidation,
  resetPasswordValidation,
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

export default router;
