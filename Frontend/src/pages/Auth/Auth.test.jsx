import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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
    getGoogleRedirectUrl: vi.fn(
      from => `http://localhost:3777/api/auth/google/redirect?from=${encodeURIComponent(from)}`,
    ),
  },
}));

function renderAuth(initialEntries = ['/auth']) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <Auth />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('Auth page - Additional options & real Google Sign-In', () => {
  const mockLoginWithGoogle = vi.fn();
  const mockCompleteOAuthLogin = vi.fn();
  const originalGoogle = window.google;

  beforeEach(() => {
    vi.clearAllMocks();
    delete window.google;
    useAuth.mockReturnValue({
      register: vi.fn(),
      login: vi.fn(),
      loginWithGoogle: mockLoginWithGoogle,
      completeOAuthLogin: mockCompleteOAuthLogin,
      requestPasswordReset: vi.fn(),
    });
    authService.getGoogleAuthConfig.mockResolvedValue({
      googleOAuthEnabled: false,
      clientId: null,
      oauthRedirectEnabled: false,
    });
  });

  afterEach(() => {
    if (originalGoogle !== undefined) {
      window.google = originalGoogle;
    } else {
      delete window.google;
    }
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

  it('shows configuration error instead of fake modal when GOOGLE_CLIENT_ID is unset', async () => {
    renderAuth();

    fireEvent.click(
      screen.getByRole('button', { name: /additional options/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /login with google account/i }),
    );

    expect(
      await screen.findByText(/google sign-in is not configured yet/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockLoginWithGoogle).not.toHaveBeenCalled();
  });

  it('authenticates via real Google Identity Services ID token credential', async () => {
    let capturedIdCallback = null;
    const renderButtonMock = vi.fn();

    window.google = {
      accounts: {
        id: {
          initialize: vi.fn(opts => {
            capturedIdCallback = opts.callback;
          }),
          renderButton: renderButtonMock,
          prompt: vi.fn(),
        },
        oauth2: {
          initTokenClient: vi.fn(() => ({
            requestAccessToken: vi.fn(),
          })),
        },
      },
    };

    authService.getGoogleAuthConfig.mockResolvedValue({
      googleOAuthEnabled: true,
      clientId: 'test-client-id.apps.googleusercontent.com',
      oauthRedirectEnabled: false,
    });

    mockLoginWithGoogle.mockResolvedValue({
      success: true,
      user: {
        id: 1,
        firstName: 'Abebe',
        lastName: 'Kebede',
        email: 'abebe@gmail.com',
        avatar: 'https://lh3.googleusercontent.com/photo.png',
      },
    });

    renderAuth();

    await waitFor(() => {
      expect(window.google.accounts.id.initialize).toHaveBeenCalledWith(
        expect.objectContaining({
          client_id: 'test-client-id.apps.googleusercontent.com',
        }),
      );
    });

    fireEvent.click(
      screen.getByRole('button', { name: /additional options/i }),
    );

    await waitFor(() => {
      expect(renderButtonMock).toHaveBeenCalled();
    });

    capturedIdCallback({ credential: 'real-google-jwt-credential' });

    await waitFor(() => {
      expect(mockLoginWithGoogle).toHaveBeenCalledWith({
        credential: 'real-google-jwt-credential',
      });
    });

    await waitFor(() => {
      expect(
        screen.getByText(/signed in with google \(abebe@gmail\.com\)/i),
      ).toBeInTheDocument();
    });
  });

  it('authenticates via pre-initialized Google OAuth2 token client when clicking the Google button', async () => {
    let tokenCallback = null;
    const requestAccessTokenMock = vi.fn(() => {
      tokenCallback({ access_token: 'real-oauth-access-token' });
    });

    window.google = {
      accounts: {
        oauth2: {
          initTokenClient: vi.fn(opts => {
            tokenCallback = opts.callback;
            return { requestAccessToken: requestAccessTokenMock };
          }),
        },
      },
    };

    authService.getGoogleAuthConfig.mockResolvedValue({
      googleOAuthEnabled: true,
      clientId: 'test-client-id.apps.googleusercontent.com',
      oauthRedirectEnabled: false,
    });

    mockLoginWithGoogle.mockResolvedValue({
      success: true,
      user: {
        id: 2,
        firstName: 'Sara',
        lastName: 'Tadesse',
        email: 'sara@gmail.com',
        avatar: null,
      },
    });

    renderAuth();

    await waitFor(() => {
      expect(window.google.accounts.oauth2.initTokenClient).toHaveBeenCalled();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /additional options/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /login with google account/i }),
    );

    expect(requestAccessTokenMock).toHaveBeenCalledWith({
      prompt: 'select_account',
    });

    await waitFor(() => {
      expect(mockLoginWithGoogle).toHaveBeenCalledWith({
        accessToken: 'real-oauth-access-token',
      });
    });
  });

  it('completes session when returning from Google OAuth redirect callback', async () => {
    mockCompleteOAuthLogin.mockResolvedValue({
      success: true,
      user: {
        id: 5,
        firstName: 'Liya',
        lastName: 'Tesfaye',
        email: 'liya@gmail.com',
      },
    });

    renderAuth(['/auth#google_token=jwt-from-callback&from=%2Fdashboard']);

    await waitFor(() => {
      expect(mockCompleteOAuthLogin).toHaveBeenCalledWith('jwt-from-callback');
    });

    await waitFor(() => {
      expect(
        screen.getByText(/signed in with google \(liya@gmail\.com\)/i),
      ).toBeInTheDocument();
    });
  });
});
