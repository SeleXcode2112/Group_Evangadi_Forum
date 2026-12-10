import { useState, useEffect } from 'react';
import {
  X,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Trash2,
  Plus,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { authService } from '../../services/auth/auth.service';
import styles from './GoogleAuthModal.module.css';

export function GoogleLogo({ size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox='0 0 24 24'
      aria-hidden='true'
      focusable='false'
    >
      <path
        fill='#4285F4'
        d='M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z'
      />
      <path
        fill='#34A853'
        d='M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z'
      />
      <path
        fill='#FBBC05'
        d='M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.28A12 12 0 0 0 0 12c0 1.93.46 3.76 1.28 5.38l4-3.1Z'
      />
      <path
        fill='#EA4335'
        d='M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z'
      />
    </svg>
  );
}

function capitalizeWord(word) {
  const cleaned = String(word || '').replace(/[^a-zA-Z0-9]/g, '').trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

function resolveDisplayProfile(email, fullName) {
  const trimmedName = String(fullName || '').trim();
  if (trimmedName) {
    const parts = trimmedName.split(/\s+/).filter(Boolean);
    const firstName = parts[0] || 'Google';
    const lastName = parts.slice(1).join(' ') || 'User';
    return {
      firstName,
      lastName,
      displayName: trimmedName,
      initials: `${firstName[0] || 'G'}${lastName[0] || ''}`.toUpperCase(),
    };
  }

  const localPart = String(email || '').trim().toLowerCase().split('@')[0] || '';
  const parts = localPart
    .split(/[._-]+/)
    .map(capitalizeWord)
    .filter(Boolean);

  const firstName = parts[0] || 'Google';
  const lastName = parts.slice(1).join(' ') || 'User';
  return {
    firstName,
    lastName,
    displayName: parts.length > 1 ? `${firstName} ${lastName}` : firstName,
    initials: `${firstName[0] || 'G'}${lastName[0] || ''}`.toUpperCase(),
  };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function GoogleAuthModal({
  isOpen,
  onClose,
  onSelectAccount,
  loading,
  initialEmail = '',
  error: externalError = null,
}) {
  const [savedAccounts, setSavedAccounts] = useState(() =>
    authService.getSavedGoogleAccounts(),
  );
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [showNewAccountForm, setShowNewAccountForm] = useState(
    () => savedAccounts.length === 0,
  );
  const [gmailInput, setGmailInput] = useState(() => {
    const trimmedInitial = initialEmail.trim().toLowerCase();
    return trimmedInitial && trimmedInitial.includes('@') ? trimmedInitial : '';
  });
  const [fullNameInput, setFullNameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = e => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const normalizedGmail = gmailInput.trim().toLowerCase();
  const hasValidPreview = EMAIL_PATTERN.test(normalizedGmail);
  const previewProfile = hasValidPreview
    ? resolveDisplayProfile(normalizedGmail, fullNameInput)
    : null;

  const handleSavedAccountClick = account => {
    if (loading) return;
    setLocalError(null);
    setPasswordInput('');
    setShowPassword(false);
    setSelectedAccount(account);
  };

  const handleRemoveSavedAccount = (e, email) => {
    e.stopPropagation();
    const updated = authService.removeSavedGoogleAccount(email);
    setSavedAccounts(updated);
    if (selectedAccount?.email?.toLowerCase() === email.toLowerCase()) {
      setSelectedAccount(null);
      setPasswordInput('');
    }
    if (updated.length === 0) {
      setShowNewAccountForm(true);
    }
  };

  const handleSelectedAccountSubmit = async e => {
    e.preventDefault();
    setLocalError(null);

    if (!passwordInput.trim()) {
      setLocalError('Please enter your password to continue.');
      return;
    }

    const derived = resolveDisplayProfile(
      selectedAccount.email,
      `${selectedAccount.firstName || ''} ${selectedAccount.lastName || ''}`.trim(),
    );

    await onSelectAccount({
      mode: 'local',
      email: selectedAccount.email,
      password: passwordInput,
      firstName: selectedAccount.firstName || derived.firstName,
      lastName: selectedAccount.lastName || derived.lastName,
      avatar: selectedAccount.avatar || null,
    });
  };

  const handleGmailSubmit = async e => {
    e.preventDefault();
    setLocalError(null);

    if (!normalizedGmail) {
      setLocalError('Please enter your Gmail address.');
      return;
    }

    if (!EMAIL_PATTERN.test(normalizedGmail)) {
      setLocalError('Please enter a valid Gmail address (e.g. name@gmail.com).');
      return;
    }

    if (!passwordInput.trim()) {
      setLocalError('Please enter a password for login.');
      return;
    }

    const resolved = resolveDisplayProfile(normalizedGmail, fullNameInput);
    await onSelectAccount({
      mode: 'local',
      email: normalizedGmail,
      password: passwordInput,
      firstName: resolved.firstName,
      lastName: resolved.lastName,
      avatar: null,
    });
  };

  const displayedError = localError || externalError;
  const selectedProfile = selectedAccount
    ? resolveDisplayProfile(
        selectedAccount.email,
        `${selectedAccount.firstName || ''} ${selectedAccount.lastName || ''}`.trim(),
      )
    : null;

  return (
    <div
      className={styles.overlay}
      role='dialog'
      aria-modal='true'
      aria-labelledby='google-auth-modal-title'
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div className={styles.modal} onClick={e => e.stopPropagation()}>
        <div className={styles.header}>
          <div className={styles.brand}>
            <span className={styles.brandIcon}>
              <GoogleLogo size={20} />
            </span>
            <div>
              <h3 id='google-auth-modal-title' className={styles.title}>
                Sign in with Google
              </h3>
              <p className={styles.subtitle}>
                Choose a Google account or sign in with Gmail and password to
                continue to Evangadi Forum
              </p>
            </div>
          </div>
          <button
            type='button'
            className={styles.closeButton}
            onClick={onClose}
            disabled={loading}
            aria-label='Close Google sign-in dialog'
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.body}>
          {selectedAccount && selectedProfile ? (
            <form
              className={styles.gmailForm}
              onSubmit={handleSelectedAccountSubmit}
            >
              <div className={styles.previewCard}>
                <div className={styles.accountAvatar}>
                  {selectedAccount.avatar ? (
                    <img
                      src={selectedAccount.avatar}
                      alt={selectedProfile.displayName}
                      referrerPolicy='no-referrer'
                    />
                  ) : (
                    <span>{selectedProfile.initials}</span>
                  )}
                </div>
                <div className={styles.accountMeta}>
                  <span className={styles.accountName}>
                    {selectedProfile.displayName}
                  </span>
                  <span className={styles.accountEmail}>
                    {selectedAccount.email}
                  </span>
                </div>
                <span className={styles.previewBadge}>
                  <CheckCircle2 size={14} />
                  <span>Selected</span>
                </span>
              </div>

              <div className={styles.fieldGroup}>
                <label
                  htmlFor='googleSelectedPasswordInput'
                  className={styles.label}
                >
                  Password
                </label>
                <div className={styles.inputWrap}>
                  <Lock size={16} className={styles.inputIcon} aria-hidden />
                  <input
                    id='googleSelectedPasswordInput'
                    type={showPassword ? 'text' : 'password'}
                    placeholder='Enter your password'
                    className={`${styles.input} ${styles.inputPassword}`}
                    value={passwordInput}
                    onChange={e => setPasswordInput(e.target.value)}
                    disabled={loading}
                    autoFocus
                  />
                  <button
                    type='button'
                    className={styles.passwordToggle}
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={
                      showPassword ? 'Hide password' : 'Show password'
                    }
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {displayedError && (
                <div className={styles.error}>{displayedError}</div>
              )}

              <div className={styles.actions}>
                <button
                  type='button'
                  className={styles.secondaryButton}
                  onClick={() => {
                    setSelectedAccount(null);
                    setPasswordInput('');
                    setLocalError(null);
                  }}
                  disabled={loading}
                >
                  <ArrowLeft size={15} />
                  <span>Back</span>
                </button>
                <button
                  type='submit'
                  className={styles.submitButton}
                  disabled={loading}
                >
                  <span>
                    {loading ? 'Signing in...' : 'Login with Google account'}
                  </span>
                  {!loading && <ArrowRight size={16} />}
                </button>
              </div>
            </form>
          ) : savedAccounts.length > 0 && !showNewAccountForm ? (
            <div className={styles.accountSection}>
              <p className={styles.sectionLabel}>Choose a Google account</p>
              <div className={styles.accountList}>
                {savedAccounts.map(account => {
                  const profile = resolveDisplayProfile(
                    account.email,
                    `${account.firstName || ''} ${account.lastName || ''}`.trim(),
                  );
                  return (
                    <div
                      key={account.email}
                      role='button'
                      tabIndex={loading ? -1 : 0}
                      className={styles.accountCard}
                      onClick={() => handleSavedAccountClick(account)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSavedAccountClick(account);
                        }
                      }}
                    >
                      <div className={styles.accountAvatar}>
                        {account.avatar ? (
                          <img
                            src={account.avatar}
                            alt={profile.displayName}
                            referrerPolicy='no-referrer'
                          />
                        ) : (
                          <span>{profile.initials}</span>
                        )}
                      </div>
                      <div className={styles.accountMeta}>
                        <span className={styles.accountName}>
                          {profile.displayName}
                        </span>
                        <span className={styles.accountEmail}>
                          {account.email}
                        </span>
                      </div>
                      <button
                        type='button'
                        className={styles.removeButton}
                        onClick={e => handleRemoveSavedAccount(e, account.email)}
                        aria-label={`Remove ${account.email}`}
                        title='Remove saved account'
                        disabled={loading}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type='button'
                className={styles.useAnotherButton}
                onClick={() => {
                  setLocalError(null);
                  setPasswordInput('');
                  setShowPassword(false);
                  setShowNewAccountForm(true);
                }}
                disabled={loading}
              >
                <Plus size={16} />
                <span>Use another Gmail account</span>
              </button>

              {displayedError && (
                <div className={styles.error}>{displayedError}</div>
              )}
            </div>
          ) : (
            <form className={styles.gmailForm} onSubmit={handleGmailSubmit}>
              <div className={styles.fieldGroup}>
                <label htmlFor='googleGmailInput' className={styles.label}>
                  Gmail Address
                </label>
                <div className={styles.inputWrap}>
                  <Mail size={16} className={styles.inputIcon} aria-hidden />
                  <input
                    id='googleGmailInput'
                    type='email'
                    placeholder='yourname@gmail.com'
                    className={styles.input}
                    value={gmailInput}
                    onChange={e => setGmailInput(e.target.value)}
                    disabled={loading}
                    autoFocus
                  />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label htmlFor='googlePasswordInput' className={styles.label}>
                  Password
                </label>
                <div className={styles.inputWrap}>
                  <Lock size={16} className={styles.inputIcon} aria-hidden />
                  <input
                    id='googlePasswordInput'
                    type={showPassword ? 'text' : 'password'}
                    placeholder='Enter your password'
                    className={`${styles.input} ${styles.inputPassword}`}
                    value={passwordInput}
                    onChange={e => setPasswordInput(e.target.value)}
                    disabled={loading}
                  />
                  <button
                    type='button'
                    className={styles.passwordToggle}
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={
                      showPassword ? 'Hide password' : 'Show password'
                    }
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label htmlFor='googleNameInput' className={styles.label}>
                  Full Name <span className={styles.optional}>(optional)</span>
                </label>
                <input
                  id='googleNameInput'
                  type='text'
                  placeholder='e.g. Abebe Kebede'
                  className={styles.inputPlain}
                  value={fullNameInput}
                  onChange={e => setFullNameInput(e.target.value)}
                  disabled={loading}
                />
              </div>

              {previewProfile && (
                <div
                  className={styles.previewCard}
                  aria-label='Google account preview'
                >
                  <div className={styles.accountAvatar}>
                    <span>{previewProfile.initials}</span>
                  </div>
                  <div className={styles.accountMeta}>
                    <span className={styles.accountName}>
                      {previewProfile.displayName}
                    </span>
                    <span className={styles.accountEmail}>
                      {normalizedGmail}
                    </span>
                  </div>
                  <span className={styles.previewBadge}>
                    <CheckCircle2 size={14} />
                    <span>Gmail ready</span>
                  </span>
                </div>
              )}

              {displayedError && (
                <div className={styles.error}>{displayedError}</div>
              )}

              <div className={styles.actions}>
                {savedAccounts.length > 0 && (
                  <button
                    type='button'
                    className={styles.secondaryButton}
                    onClick={() => {
                      setLocalError(null);
                      setPasswordInput('');
                      setShowNewAccountForm(false);
                    }}
                    disabled={loading}
                  >
                    Saved accounts
                  </button>
                )}
                <button
                  type='submit'
                  className={styles.submitButton}
                  disabled={loading}
                >
                  <span>
                    {loading ? 'Signing in...' : 'Login with Gmail account'}
                  </span>
                  {!loading && <ArrowRight size={16} />}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
