/**
 * Authentication page combining login and registration views.
 * Toggles between sign-in and sign-up modes using local state and smooth animations,
 * avoiding full page reloads. Validates inputs before sending API requests, and redirects
 * authenticated users back to their previously requested route or to the dashboard.
 *
 * Future improvement: Add OAuth providers (Google, GitHub) and password strength indicators.
 */
import { useState } from 'react';

import { motion as Motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Sparkles,
  Code,
  ArrowRight,
  Eye,
  EyeOff,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { authService } from '../../services/auth/auth.service';
import ThemeToggle from '../../components/ThemeToggle/ThemeToggle';
import PasswordRequirements from '../../components/PasswordRequirements/PasswordRequirements';
import { validatePasswordStrength } from '../../utils/passwordValidator';
import evangadiForumLogo from '../../assets/Logo.png';
import GoogleAuthModal, { GoogleLogo } from './GoogleAuthModal';
import styles from './Auth.module.css';

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser window is unavailable.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Google Sign-In script.')),
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Failed to load Google Sign-In script.'));
    document.head.appendChild(script);
  });
}

export default function Auth() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register, login, loginWithGoogle, requestPasswordReset } = useAuth();
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const isLogin = authMode === 'login';

  // Registration & Login form state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);

  // Forgot password form state
  const [resetEmail, setResetEmail] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  // Error and loading state
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);

  // Additional options & Google OAuth / Gmail picker state
  const [showAdditionalOptions, setShowAdditionalOptions] = useState(false);
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleModalError, setGoogleModalError] = useState(null);
  const [connectedGoogleAccount, setConnectedGoogleAccount] = useState(null);

  const switchMode = mode => {
    setError(null);
    setSuccessMessage(null);
    setResetSuccess(false);
    setShowAdditionalOptions(false);
    setGoogleModalOpen(false);
    setGoogleModalError(null);
    setConnectedGoogleAccount(null);
    setIsPasswordFocused(false);
    setAuthMode(mode);
  };

  const completeGoogleSignIn = async payload => {
    setError(null);
    setGoogleModalError(null);
    setGoogleLoading(true);
    try {
      const result = await loginWithGoogle(payload);
      const signedInUser = result?.user || null;
      if (signedInUser) {
        setConnectedGoogleAccount(signedInUser);
        setSuccessMessage(
          `Signed in with Google (${signedInUser.email}). Redirecting...`,
        );
      } else {
        setSuccessMessage('Google sign-in successful. Redirecting...');
      }
      setGoogleModalOpen(false);
      await new Promise(resolve => setTimeout(resolve, 1000));
      const from = location.state?.from?.pathname || '/dashboard';
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err.message || 'Google sign-in failed. Please try again.';
      setGoogleModalError(msg);
      setError(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleButtonClick = async () => {
    setError(null);
    setSuccessMessage(null);
    setGoogleModalError(null);
    setGoogleLoading(true);

    try {
      const config = await authService.getGoogleAuthConfig();

      if (config.googleOAuthEnabled && config.clientId) {
        try {
          await loadGoogleIdentityScript();
          if (window.google?.accounts?.oauth2) {
            const tokenClient = window.google.accounts.oauth2.initTokenClient({
              client_id: config.clientId,
              scope: 'openid email profile',
              callback: tokenResponse => {
                if (tokenResponse?.error) {
                  setGoogleLoading(false);
                  setError(
                    tokenResponse.error_description ||
                      'Google sign-in was cancelled.',
                  );
                  return;
                }
                if (tokenResponse?.access_token) {
                  completeGoogleSignIn({
                    accessToken: tokenResponse.access_token,
                  });
                } else {
                  setGoogleLoading(false);
                  setError('Google did not return an access token.');
                }
              },
              error_callback: () => {
                setGoogleLoading(false);
                if (config.localFallbackEnabled) {
                  setGoogleModalOpen(true);
                } else {
                  setError('Google sign-in popup was closed or blocked.');
                }
              },
            });

            tokenClient.requestAccessToken({ prompt: 'select_account' });
            return;
          }
        } catch (gisErr) {
          if (!config.localFallbackEnabled) {
            throw gisErr;
          }
        }
      }

      setGoogleLoading(false);
      setGoogleModalOpen(true);
    } catch (err) {
      setGoogleLoading(false);
      setError(err.message || 'Unable to start Google sign-in.');
    }
  };

  // Handle forgot password submission
  const handleResetSubmit = async e => {
    e.preventDefault();
    setError(null);
    const normalizedEmail = resetEmail.trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!normalizedEmail) {
      setError('Email is required.');
      return;
    }

    if (!emailPattern.test(normalizedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      await requestPasswordReset(normalizedEmail);
      setResetSuccess(true);
    } catch (err) {
      setError(err.message || 'Failed to send password reset link.');
    } finally {
      setLoading(false);
    }
  };

  // Handle form submission for both login and registration
  const handleSubmit = async e => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    const normalizedEmail = email.trim().toLowerCase();
    // regex for email validation
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!normalizedEmail) {
      setError('Email is required.');
      return;
    }

    if (!emailPattern.test(normalizedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!password.trim()) {
      setError('Password is required.');
      return;
    }

    const trimmedFirstName = firstName.trim();
    const trimmedLastName = lastName.trim();

    if (!isLogin) {
      if (!trimmedFirstName) {
        setError('First name is required.');
        return;
      }
      if (trimmedFirstName.length < 3) {
        setError('First name must be at least 3 characters long.');
        return;
      }
      if (!trimmedLastName) {
        setError('Last name is required.');
        return;
      }
      if (trimmedLastName.length < 3) {
        setError('Last name must be at least 3 characters long.');
        return;
      }
      const passwordError = validatePasswordStrength(password);
      if (passwordError) {
        setError(passwordError);
        return;
      }
    }

    setLoading(true);

    try {
      if (isLogin) {
        // Login flow
        await login({ email: normalizedEmail, password });
        setSuccessMessage('Sign-in successful. Redirecting...');
        // Clear form fields
        setEmail('');
        setPassword('');
        setShowPassword(false);
        // Delay redirect to show successful message
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Check location state for original URL after login
        // Redirect to original URL if present, otherwise dashboard
        const from = location.state?.from?.pathname || '/dashboard';
        navigate(from, { replace: true });
      } else {
        // Registration flow
        await register({
          firstName: trimmedFirstName,
          lastName: trimmedLastName,
          email: normalizedEmail,
          password,
        });
        setSuccessMessage('Registration successful! Please log in.');
        // Clear registration sensitive fields, keep email for convenience
        setFirstName('');
        setLastName('');
        setPassword('');
        // Automatically switch to login form after 1.5 seconds and clear message
        setTimeout(() => {
          setAuthMode('login');
          setSuccessMessage(null);
        }, 1000);
      }
    } catch (err) {
      setError(err.message || 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.auth}>
      {/* Left: Info Section */}
      <section className={styles.auth__info}>
        <div className={styles.auth__infoContent}>
          <header className={styles.auth__infoHeader}>
            <div
              className={styles.auth__infoBranding}
              onClick={() => navigate('/')}
              title='Go to Home'
              role='button'
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate('/');
                }
              }}
            >
              <div className={styles.auth__infoLogo}>
                <img
                  src={evangadiForumLogo}
                  alt="Evangadi Forum"
                  className={styles.auth__infoLogoImg}
                />
              </div>
              <p className={styles.auth__infoTagline}>
                Learn together. Ask with context.
              </p>
            </div>
            <p className={styles.auth__infoDescription}>
              Sign in to post technical questions, follow threads, and search
              the forum with both keyword and AI similarity modes, built for
              Evangadi coursework and peer review.
            </p>
          </header>

          <div className={styles.auth__features}>
            <div className={styles.auth__feature}>
              <div className={styles.auth__featureIcon}>
                <Sparkles size={20} />
              </div>
              <div className={styles.auth__featureContent}>
                <h3 className={styles.auth__featureTitle}>Visible reasoning</h3>
                <p className={styles.auth__featureDescription}>
                  Threads stay readable: markdown, code blocks, and replies
                  build a mini knowledge base your cohort can revisit before
                  exams.
                </p>
              </div>
            </div>
            <div className={styles.auth__feature}>
              <div className={styles.auth__featureIcon}>
                <Code size={20} />
              </div>
              <div className={styles.auth__featureContent}>
                <h3 className={styles.auth__featureTitle}>
                  Low-friction workflow
                </h3>
                <p className={styles.auth__featureDescription}>
                  One layout for asking, answering, and scanning search results,
                  so you spend energy on the problem, not on hunting controls.
                </p>
              </div>
            </div>
          </div>

          <div className={styles.auth__infoFooter}>
            <div className={styles.auth__infoFooterContent}>
              <div className={styles.auth__infoAvatars}>
                {[1, 2, 3].map(i => (
                  <img
                    key={i}
                    src={`https://picsum.photos/seed/${i + 50}/100/100`}
                    className={styles.auth__infoAvatar}
                    alt='u'
                    referrerPolicy='no-referrer'
                  />
                ))}
              </div>
              <span className={styles.auth__infoBadge}>
                Evangadi cohorts · weekly stand-ups · office-hour style help
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Right: Auth Forms */}
      <section className={styles.auth__formSection}>
        <div className={styles.auth__themeSwitch}>
          <ThemeToggle variant='pill' />
        </div>
        <div className={styles.auth__formContainer}>
          <AnimatePresence mode='wait'>
            {authMode === 'forgot' ? (
              <Motion.div
                key='forgot'
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <div className={styles.auth__formHeader}>
                  <h2 className={styles.auth__formTitle}>Reset Your Password</h2>
                  <p className={styles.auth__formSubtitle}>
                    Enter your email address to receive a password reset link.
                  </p>
                </div>

                {resetSuccess ? (
                  <div className={styles.auth__resetSuccessContainer}>
                    <div className={styles.auth__resetSuccessCard}>
                      Password reset link has been sent successfully! Please check your
                      email and follow the instructions to reset your password.
                    </div>
                  </div>
                ) : (
                  <form className={styles.auth__form} onSubmit={handleResetSubmit}>
                    <div className={styles.auth__inputGroup}>
                      <label htmlFor='resetEmail' className={styles.auth__label}>
                        Email
                      </label>
                      <input
                        id='resetEmail'
                        type='email'
                        placeholder='Enter your Email Address'
                        className={styles.auth__input}
                        value={resetEmail}
                        onChange={e => setResetEmail(e.target.value)}
                      />
                    </div>

                    {error && <div className={styles.auth__error}>{error}</div>}

                    <div className={styles.auth__buttonContainer}>
                      <button
                        type='submit'
                        className={`${styles.auth__button} ${styles['auth__button--primary']}`}
                        disabled={loading}
                      >
                        {loading ? 'Processing...' : 'Reset'}
                        {!loading && (
                          <ArrowRight
                            size={16}
                            className={styles.auth__buttonIcon}
                          />
                        )}
                      </button>
                    </div>
                  </form>
                )}

                <footer className={styles.auth__formFooter}>
                  <div className={styles.auth__resetFooterLinks}>
                    <p className={styles.auth__formFooterText}>
                      Already have an account?{' '}
                      <button
                        type='button'
                        onClick={() => switchMode('login')}
                        className={styles.auth__formFooterLink}
                      >
                        Log in
                      </button>
                    </p>
                    <p className={styles.auth__formFooterText}>
                      Don’t have an account?{' '}
                      <button
                        type='button'
                        onClick={() => switchMode('register')}
                        className={styles.auth__formFooterLink}
                      >
                        Sign Up
                      </button>
                    </p>
                  </div>
                </footer>
              </Motion.div>
            ) : (
              <Motion.div
                key={isLogin ? 'login' : 'register'}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <div className={styles.auth__formHeader}>
                  <h2 className={styles.auth__formTitle}>
                    {isLogin ? 'Sign in to your account' : 'Create an account'}
                  </h2>
                  <p className={styles.auth__formSubtitle}>
                    {isLogin
                      ? 'Enter your email address and password to continue.'
                      : 'Complete the form below to create your account.'}
                  </p>
                </div>

                <form className={styles.auth__form} onSubmit={handleSubmit}>
                  {!isLogin && (
                    <>
                      <div className={styles.auth__inputGroup}>
                        <label htmlFor='firstName' className={styles.auth__label}>
                          First Name
                        </label>
                        <input
                          id='firstName'
                          type='text'
                          placeholder='First name'
                          className={styles.auth__input}
                          value={firstName}
                          onChange={e => setFirstName(e.target.value)}
                        />
                      </div>

                      <div className={styles.auth__inputGroup}>
                        <label htmlFor='lastName' className={styles.auth__label}>
                          Last Name
                        </label>
                        <input
                          id='lastName'
                          type='text'
                          placeholder='Last name'
                          className={styles.auth__input}
                          value={lastName}
                          onChange={e => setLastName(e.target.value)}
                        />
                      </div>
                    </>
                  )}

                  <div className={styles.auth__inputGroup}>
                    <label htmlFor='email' className={styles.auth__label}>
                      Email Address
                    </label>
                    <input
                      id='email'
                      type='email'
                      placeholder='Enter your email address'
                      className={styles.auth__input}
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                    />
                  </div>

                  <div className={styles.auth__inputGroup}>
                    <div className={styles.auth__labelRow}>
                      <label htmlFor='password' className={styles.auth__label}>
                        Password
                      </label>
                    </div>
                    <div
                      className={styles.auth__passwordWrap}
                      onFocus={() => setIsPasswordFocused(true)}
                      onBlur={e => {
                        if (!e.currentTarget.contains(e.relatedTarget)) {
                          setIsPasswordFocused(false);
                        }
                      }}
                    >
                      <input
                        id='password'
                        type={showPassword ? 'text' : 'password'}
                        placeholder='••••••••'
                        className={`${styles.auth__input} ${styles.auth__inputPassword}`}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                      />
                      <button
                        type='button'
                        className={styles.auth__passwordToggle}
                        onClick={() => setShowPassword(v => !v)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        aria-pressed={showPassword}
                      >
                        {showPassword ? (
                          <EyeOff size={18} aria-hidden />
                        ) : (
                          <Eye size={18} aria-hidden />
                        )}
                      </button>
                    </div>

                    {/* Password criteria appear when password input is clicked/focused or non-empty */}
                    {!isLogin && (isPasswordFocused || password.length > 0) && (
                      <PasswordRequirements password={password} />
                    )}

                    {/* Forgot password link placed below the password input */}
                    {isLogin && (
                      <div className={styles.auth__forgotRow}>
                        <button
                          type='button'
                          onClick={() => switchMode('forgot')}
                          className={styles.auth__forgotLink}
                        >
                          Forgot password?
                        </button>
                      </div>
                    )}
                  </div>

                  {connectedGoogleAccount && (
                    <div
                      className={styles.auth__googleAccountCard}
                      role='status'
                    >
                      <div className={styles.auth__googleAccountAvatar}>
                        {connectedGoogleAccount.avatar ? (
                          <img
                            src={connectedGoogleAccount.avatar}
                            alt={`${connectedGoogleAccount.firstName} ${connectedGoogleAccount.lastName}`}
                            referrerPolicy='no-referrer'
                          />
                        ) : (
                          <span>
                            {(connectedGoogleAccount.firstName?.[0] || 'G') +
                              (connectedGoogleAccount.lastName?.[0] || '')}
                          </span>
                        )}
                      </div>
                      <div className={styles.auth__googleAccountInfo}>
                        <span className={styles.auth__googleAccountName}>
                          {connectedGoogleAccount.firstName}{' '}
                          {connectedGoogleAccount.lastName}
                        </span>
                        <span className={styles.auth__googleAccountEmail}>
                          {connectedGoogleAccount.email}
                        </span>
                      </div>
                      <span className={styles.auth__googleAccountBadge}>
                        Google
                      </span>
                    </div>
                  )}

                  {successMessage && (
                    <div className={styles.auth__success}>{successMessage}</div>
                  )}

                  {error && <div className={styles.auth__error}>{error}</div>}

                  <div className={styles.auth__buttonContainer}>
                    <button
                      type='submit'
                      className={`${styles.auth__button} ${styles['auth__button--primary']}`}
                      disabled={loading || googleLoading}
                    >
                      {loading
                        ? 'Processing...'
                        : isLogin
                        ? 'Sign In'
                        : 'Create Account'}
                      {!loading && (
                        <ArrowRight
                          size={16}
                          className={styles.auth__buttonIcon}
                        />
                      )}
                    </button>
                  </div>

                  <div className={styles.auth__divider}>
                    <div className={styles.auth__dividerLine}>
                      <div className={styles.auth__dividerBorder}></div>
                    </div>
                    <button
                      type='button'
                      onClick={() => setShowAdditionalOptions(v => !v)}
                      className={styles.auth__dividerButton}
                      aria-expanded={showAdditionalOptions}
                    >
                      <span>Additional options</span>
                      <ChevronDown
                        size={14}
                        className={`${styles.auth__dividerChevron} ${
                          showAdditionalOptions
                            ? styles['auth__dividerChevron--open']
                            : ''
                        }`}
                        aria-hidden
                      />
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {showAdditionalOptions && (
                      <Motion.div
                        key='additional-options'
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                        className={styles.auth__additionalOptionsWrap}
                      >
                        <div className={styles.auth__socialButtons}>
                          <button
                            type='button'
                            className={`${styles.auth__button} ${styles['auth__button--social']}`}
                            onClick={handleGoogleButtonClick}
                            disabled={loading || googleLoading}
                          >
                            <GoogleLogo size={18} />
                            <span>
                              {googleLoading
                                ? 'Connecting Google...'
                                : 'Login with Google account'}
                            </span>
                          </button>
                        </div>
                      </Motion.div>
                    )}
                  </AnimatePresence>
                </form>

                <footer className={styles.auth__formFooter}>
                  <p className={styles.auth__formFooterText}>
                    {isLogin
                      ? "Don't have an account?"
                      : 'Already have an account?'}
                    <button
                      type='button'
                      onClick={() => switchMode(isLogin ? 'register' : 'login')}
                      className={styles.auth__formFooterLink}
                    >
                      {isLogin ? 'Create an account' : 'Back to sign in'}
                    </button>
                  </p>
                </footer>
              </Motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {googleModalOpen && (
        <GoogleAuthModal
          isOpen={googleModalOpen}
          onClose={() => {
            if (!googleLoading) {
              setGoogleModalOpen(false);
              setGoogleModalError(null);
            }
          }}
          onSelectAccount={completeGoogleSignIn}
          loading={googleLoading}
          initialEmail={email}
          error={googleModalError}
        />
      )}
    </div>
  );
}
