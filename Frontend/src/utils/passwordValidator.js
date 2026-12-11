/**
 * Password strength and character validation helper.
 * Single source of truth for both form validation and live requirement checklists.
 */
export const PASSWORD_REQUIREMENTS = [
  {
    id: 'length',
    label: 'At least 8 characters',
    errorMessage: 'Password must be at least 8 characters long.',
    test: (password) => password.length >= 8,
  },
  {
    id: 'uppercase',
    label: 'At least 1 uppercase letter (A-Z)',
    errorMessage: 'Password must contain at least one uppercase letter (A-Z).',
    test: (password) => /[A-Z]/.test(password),
  },
  {
    id: 'lowercase',
    label: 'At least 1 lowercase letter (a-z)',
    errorMessage: 'Password must contain at least one lowercase letter (a-z).',
    test: (password) => /[a-z]/.test(password),
  },
  {
    id: 'number',
    label: 'At least 1 number (0-9)',
    errorMessage: 'Password must contain at least one number (0-9).',
    test: (password) => /[0-9]/.test(password),
  },
  {
    id: 'special',
    label: 'At least 1 special character (!@#$%^&*...)',
    errorMessage:
      'Password must contain at least one special character (!@#$%^&*...).',
    test: (password) => /[^A-Za-z0-9]/.test(password),
  },
];

export const validatePasswordStrength = (password) => {
  if (!password) {
    return 'Password is required.';
  }

  for (const requirement of PASSWORD_REQUIREMENTS) {
    if (!requirement.test(password)) {
      return requirement.errorMessage;
    }
  }

  return null;
};
