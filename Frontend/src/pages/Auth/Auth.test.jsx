import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Auth from './Auth';
import { useAuth } from '../../contexts/AuthContext';
import { authService } from '../../services/auth/auth.service';
import { ThemeProvider } from '../../contexts/ThemeContext';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../../services/auth/auth.service', () => ({
  authService: {
    getGoogleAuthConfig: vi.fn(),
    getSavedGoogleAccounts: vi.fn(),
    removeSavedGoogleAccount: vi.fn(),
  },
}));

function renderAuth() {
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('Auth page - Additional options & Google login', () => {
  const mockLoginWithGoogle = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({
      register: vi.fn(),
      login: vi.fn(),
      loginWithGoogle: mockLoginWithGoogle,
      requestPasswordReset: vi.fn(),
    });
    authService.getGoogleAuthConfig.mockResolvedValue({
      googleOAuthEnabled: false,
      clientId: null,
      localFallbackEnabled: true,
    });
    authService.getSavedGoogleAccounts.mockReturnValue([]);
  });

  it('reveals "Login with Google account" when clicking "Additional options"', () => {
    renderAuth();

    expect(
      screen.queryByRole('button', { name: /login with google account/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /additional options/i }),
    );

    expect(
      screen.getByRole('button', { name: /login with google account/i }),
    ).toBeInTheDocument();
  });

  it('displays saved Google accounts, requests password, and signs in with Gmail', async () => {
    authService.getSavedGoogleAccounts.mockReturnValue([
      {
        email: 'abebe@gmail.com',
        firstName: 'Abebe',
        lastName: 'Kebede',
        avatar: null,
      },
    ]);

    mockLoginWithGoogle.mockResolvedValue({
      success: true,
      user: {
        id: 1,
        firstName: 'Abebe',
        lastName: 'Kebede',
        email: 'abebe@gmail.com',
        avatar: null,
      },
    });

    renderAuth();

    fireEvent.click(
      screen.getByRole('button', { name: /additional options/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /login with google account/i }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(await screen.findByText('Abebe Kebede')).toBeInTheDocument();
    expect(screen.getByText('abebe@gmail.com')).toBeInTheDocument();

    fireEvent.click(screen.getByText('abebe@gmail.com'));

    const passwordInput = await within(dialog).findByLabelText(/^password$/i);
    fireEvent.change(passwordInput, { target: { value: 'MyPass123' } });

    fireEvent.click(
      within(dialog).getByRole('button', {
        name: /login with google account/i,
      }),
    );

    await waitFor(() => {
      expect(mockLoginWithGoogle).toHaveBeenCalledWith({
        mode: 'local',
        email: 'abebe@gmail.com',
        password: 'MyPass123',
        firstName: 'Abebe',
        lastName: 'Kebede',
        avatar: null,
      });
    });

    await waitFor(() => {
      expect(
        screen.getByText(/signed in with google \(abebe@gmail\.com\)/i),
      ).toBeInTheDocument();
    });
  });

  it('requires password when entering a Gmail account, previews the Google account, and logs in', async () => {
    mockLoginWithGoogle.mockResolvedValue({
      success: true,
      user: {
        id: 2,
        firstName: 'Sara',
        lastName: 'Tadesse',
        email: 'sara.tadesse@gmail.com',
        avatar: null,
      },
    });

    renderAuth();

    fireEvent.click(
      screen.getByRole('button', { name: /additional options/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /login with google account/i }),
    );

    const dialog = await screen.findByRole('dialog');
    const gmailInput = await within(dialog).findByLabelText(/gmail address/i);
    fireEvent.change(gmailInput, {
      target: { value: 'sara.tadesse@gmail.com' },
    });

    expect(
      within(dialog).getByLabelText('Google account preview'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Sara Tadesse')).toBeInTheDocument();

    // Attempting login without password shows validation error
    fireEvent.click(
      within(dialog).getByRole('button', { name: /login with gmail account/i }),
    );
    expect(
      await within(dialog).findByText(/please enter a password for login/i),
    ).toBeInTheDocument();
    expect(mockLoginWithGoogle).not.toHaveBeenCalled();

    const passwordInput = within(dialog).getByLabelText(/^password$/i);
    fireEvent.change(passwordInput, { target: { value: 'SaraPass123' } });

    fireEvent.click(
      within(dialog).getByRole('button', { name: /login with gmail account/i }),
    );

    await waitFor(() => {
      expect(mockLoginWithGoogle).toHaveBeenCalledWith({
        mode: 'local',
        email: 'sara.tadesse@gmail.com',
        password: 'SaraPass123',
        firstName: 'Sara',
        lastName: 'Tadesse',
        avatar: null,
      });
    });
  });
});
