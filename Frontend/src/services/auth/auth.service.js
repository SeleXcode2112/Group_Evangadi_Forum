import { apiClient } from '../core/api.client.js';

const GOOGLE_ACCOUNTS_STORAGE_KEY = 'evangadi_google_accounts';

/**
 * Registers a new user.
 * @param {Object} userData - User details for registration.
 */
async function register(userData) {
  try {
    const response = await apiClient.post('/api/auth/register', userData);
    return { user: response.data.user };
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Logs in an existing user and stores their session in localStorage.
 * @param {Object} credentials - User login credentials.
 */
async function login(credentials) {
  try {
    const response = await apiClient.post('/api/auth/login', credentials);
    const { user, token } = response.data;

    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));

    return { user, token };
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Fetches Google OAuth configuration (checks frontend env first, then backend).
 */
async function getGoogleAuthConfig() {
  const runtimeClientId =
    typeof window !== "undefined"
      ? window.__APP_CONFIG__?.GOOGLE_CLIENT_ID?.trim()
      : "";
  const envClientId =
    runtimeClientId || import.meta.env.VITE_GOOGLE_CLIENT_ID || null;
  try {
    const response = await apiClient.get('/api/auth/google/config');
    const backendConfig = response.data || {};
    const clientId = envClientId || backendConfig.clientId || null;
    return {
      googleOAuthEnabled: Boolean(clientId),
      clientId,
      localFallbackEnabled:
        backendConfig.localFallbackEnabled !== undefined
          ? backendConfig.localFallbackEnabled
          : !clientId,
    };
  } catch {
    return {
      googleOAuthEnabled: Boolean(envClientId),
      clientId: envClientId,
      localFallbackEnabled: !envClientId,
    };
  }
}

/**
 * Authenticates a user using Google OAuth tokens or local Gmail picker payload.
 * @param {Object} payload - { credential?, accessToken?, mode?, email?, firstName?, lastName?, avatar? }
 */
async function loginWithGoogle(payload) {
  try {
    const response = await apiClient.post('/api/auth/google', payload);
    const { user, token } = response.data;

    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));

    if (user?.email) {
      saveGoogleAccount({
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        avatar: user.avatar || null,
      });
    }

    return { user, token };
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Reads previously used Google/Gmail accounts stored in localStorage.
 */
function getSavedGoogleAccounts() {
  try {
    const raw = localStorage.getItem(GOOGLE_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(item => item && typeof item.email === 'string')
      : [];
  } catch {
    localStorage.removeItem(GOOGLE_ACCOUNTS_STORAGE_KEY);
    return [];
  }
}

/**
 * Saves or updates a Google/Gmail account in the browser's quick-account list.
 */
function saveGoogleAccount(account) {
  if (!account?.email) return [];
  const normalizedEmail = account.email.trim().toLowerCase();
  const nextEntry = {
    email: normalizedEmail,
    firstName: account.firstName || '',
    lastName: account.lastName || '',
    avatar: account.avatar || null,
    lastUsedAt: new Date().toISOString(),
  };

  const existing = getSavedGoogleAccounts().filter(
    item => item.email.toLowerCase() !== normalizedEmail,
  );
  const updated = [nextEntry, ...existing].slice(0, 6);
  localStorage.setItem(GOOGLE_ACCOUNTS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

/**
 * Removes a saved Google/Gmail account from the quick-account list.
 */
function removeSavedGoogleAccount(email) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const updated = getSavedGoogleAccounts().filter(
    item => item.email.toLowerCase() !== normalizedEmail,
  );
  localStorage.setItem(GOOGLE_ACCOUNTS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

/**
 * Logs out the current user by clearing localStorage.
 */
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

/**
 * Retrieves the stored JWT token from localStorage.
 */
function getStoredToken() {
  return localStorage.getItem('token');
}

/**
 * Retrieves the stored user object from localStorage.
 */
function getStoredUser() {
  const userJson = localStorage.getItem('user');
  if (!userJson) return null;

  try {
    return JSON.parse(userJson);
  } catch (error) {
    // If JSON parsing fails, clear invalid data
    localStorage.removeItem('user');
    return null;
  }
}

/**
 * Checks if the user is currently authenticated based on local storage.
 */
function isAuthenticated() {
  return !!getStoredToken();
}

/**
 * Centralized error handler for auth service requests.
 */
function handleAuthError(error) {
  if (!error.response) {
    if (error.code === 'ECONNABORTED') {
      return new Error('Request timed out. Please try again.');
    }
    return new Error(
      'Unable to connect to server. Please check your internet connection.',
    );
  }

  const status = error.response.status;
  const backendMessage =
    error.response.data?.msg || error.response.data?.message;

  switch (status) {
    case 400:
      return new Error(backendMessage || 'Invalid input data.');
    case 401:
      return new Error(backendMessage || 'Invalid email or password.');
    case 500:
      return new Error(
        'Something went wrong on our end. Please try again later.',
      );
    default:
      return new Error(backendMessage || 'An unexpected error occurred.');
  }
}

/**
 * Requests a password reset link for the given email.
 * @param {string} email - The user's email address.
 */
async function requestPasswordReset(email) {
  try {
    const response = await apiClient.post('/api/auth/forgot-password', { email });
    return response.data;
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Sets a new password using a verified reset token.
 * @param {Object} payload - { token, newPassword }
 */
async function resetPassword({ token, newPassword }) {
  try {
    const response = await apiClient.post('/api/auth/reset-password', {
      token,
      newPassword,
    });
    return response.data;
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Service for handling auth-related requests.
 */
export const authService = {
  register,
  login,
  loginWithGoogle,
  getGoogleAuthConfig,
  getSavedGoogleAccounts,
  saveGoogleAccount,
  removeSavedGoogleAccount,
  requestPasswordReset,
  resetPassword,
  logout,
  getStoredToken,
  getStoredUser,
  isAuthenticated,
};
