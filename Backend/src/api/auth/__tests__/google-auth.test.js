import { test, describe, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const { db } = await import('../../../../db/config.js');
const { default: authRoutes } = await import('../routes/auth.routes.js');
const { errorHandler } = await import('../../../middleware/error-handler.js');

const app = express();
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use(errorHandler);

async function requestJson(method, path, body) {
  const server = app.listen(0);
  const port = server.address().port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      redirect: 'manual',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, headers: res.headers, data };
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

describe('Google Auth API', () => {
  const originalClientId = process.env.GOOGLE_CLIENT_ID;
  const originalClientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    process.env.NODE_ENV = 'test';
  });

  afterEach(() => {
    mock.restoreAll();
    globalThis.fetch = originalFetch;
    if (originalClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = originalClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
    if (originalClientSecret !== undefined) {
      process.env.GOOGLE_CLIENT_SECRET = originalClientSecret;
    } else {
      delete process.env.GOOGLE_CLIENT_SECRET;
    }
    if (originalNodeEnv !== undefined) {
      process.env.NODE_ENV = originalNodeEnv;
    } else {
      delete process.env.NODE_ENV;
    }
  });

  test('GET /api/auth/google/config disables local fallback and reports config state', async () => {
    const unconfigured = await requestJson('GET', '/api/auth/google/config');
    assert.equal(unconfigured.status, 200);
    assert.equal(unconfigured.data.success, true);
    assert.equal(unconfigured.data.googleOAuthEnabled, false);
    assert.equal(unconfigured.data.clientId, null);
    assert.equal(unconfigured.data.oauthRedirectEnabled, false);
    assert.equal(unconfigured.data.localFallbackEnabled, false);

    process.env.GOOGLE_CLIENT_ID = 'client-123.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'secret-xyz';

    const configured = await requestJson('GET', '/api/auth/google/config');
    assert.equal(configured.status, 200);
    assert.equal(configured.data.googleOAuthEnabled, true);
    assert.equal(
      configured.data.clientId,
      'client-123.apps.googleusercontent.com'
    );
    assert.equal(configured.data.oauthRedirectEnabled, true);
    assert.equal(configured.data.localFallbackEnabled, false);
  });

  test('POST /api/auth/google rejects fake local mode or missing OAuth credentials', async () => {
    const { status, data } = await requestJson('POST', '/api/auth/google', {
      mode: 'local',
      email: 'abebe.kebede@gmail.com',
      password: 'SecretPassword123',
    });

    assert.equal(status, 400);
    assert.match(data.msg, /credential, accessToken, or authorization code/i);
  });

  test('POST /api/auth/google verifies ID token credential, checks aud, provisions new user, and returns JWT', async () => {
    process.env.GOOGLE_CLIENT_ID = 'my-client.apps.googleusercontent.com';

    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith('https://oauth2.googleapis.com/tokeninfo')) {
        return {
          ok: true,
          json: async () => ({
            iss: 'https://accounts.google.com',
            aud: 'my-client.apps.googleusercontent.com',
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            email: 'abebe.kebede@gmail.com',
            email_verified: 'true',
            given_name: 'Abebe',
            family_name: 'Kebede',
            picture: 'https://lh3.googleusercontent.com/abebe.png',
          }),
        };
      }
      return originalFetch(url, init);
    };

    const executeMock = mock.method(db, 'execute', async sql => {
      if (sql.includes('SELECT user_id, first_name')) {
        return [[]];
      }
      if (sql.includes('INSERT INTO users')) {
        return [{ insertId: 42 }];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    const { status, data } = await requestJson('POST', '/api/auth/google', {
      credential: 'valid-google-id-token',
    });

    assert.equal(status, 200);
    assert.equal(data.success, true);
    assert.equal(data.user.id, 42);
    assert.equal(data.user.firstName, 'Abebe');
    assert.equal(data.user.lastName, 'Kebede');
    assert.equal(data.user.email, 'abebe.kebede@gmail.com');
    assert.equal(
      data.user.avatar,
      'https://lh3.googleusercontent.com/abebe.png'
    );

    const decoded = jwt.verify(data.token, process.env.JWT_SECRET);
    assert.equal(decoded.id, 42);
    assert.equal(executeMock.mock.callCount(), 2);
  });

  test('POST /api/auth/google rejects ID token with mismatched audience', async () => {
    process.env.GOOGLE_CLIENT_ID = 'expected-client.apps.googleusercontent.com';

    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith('https://oauth2.googleapis.com/tokeninfo')) {
        return {
          ok: true,
          json: async () => ({
            iss: 'https://accounts.google.com',
            aud: 'other-client.apps.googleusercontent.com',
            email: 'sara@gmail.com',
            email_verified: 'true',
          }),
        };
      }
      return originalFetch(url, init);
    };

    const { status, data } = await requestJson('POST', '/api/auth/google', {
      credential: 'wrong-aud-token',
    });

    assert.equal(status, 401);
    assert.match(data.msg, /audience mismatch/i);
  });

  test('POST /api/auth/google blocks suspended accounts after Google verification', async () => {
    globalThis.fetch = async (url, init) => {
      if (
        String(url).startsWith('https://www.googleapis.com/oauth2/v3/userinfo')
      ) {
        return {
          ok: true,
          json: async () => ({
            email: 'sara@gmail.com',
            email_verified: true,
            given_name: 'Sara',
            family_name: 'Tadesse',
          }),
        };
      }
      return originalFetch(url, init);
    };

    mock.method(db, 'execute', async sql => {
      if (sql.includes('SELECT user_id, first_name')) {
        return [
          [
            {
              user_id: 7,
              first_name: 'Sara',
              last_name: 'Tadesse',
              email: 'sara@gmail.com',
              avatar: null,
              password_hash: 'unused',
              role: 'user',
              is_suspended: 1,
            },
          ],
        ];
      }
      return [[]];
    });

    const { status, data } = await requestJson('POST', '/api/auth/google', {
      accessToken: 'valid-token',
    });

    assert.equal(status, 403);
    assert.match(data.msg, /suspended/i);
  });

  test('POST /api/auth/google verifies accessToken against Google userinfo and updates missing avatar', async () => {
    globalThis.fetch = async (url, init) => {
      if (
        String(url).startsWith('https://www.googleapis.com/oauth2/v3/userinfo')
      ) {
        return {
          ok: true,
          json: async () => ({
            email: 'liya.tesfaye@gmail.com',
            email_verified: true,
            given_name: 'Liya',
            family_name: 'Tesfaye',
            picture: 'https://lh3.googleusercontent.com/avatar.png',
          }),
        };
      }
      return originalFetch(url, init);
    };

    mock.method(db, 'execute', async sql => {
      if (sql.includes('SELECT user_id, first_name')) {
        return [
          [
            {
              user_id: 19,
              first_name: 'Liya',
              last_name: 'Tesfaye',
              email: 'liya.tesfaye@gmail.com',
              avatar: null,
              role: 'user',
              is_suspended: 0,
            },
          ],
        ];
      }
      if (sql.includes('UPDATE users SET avatar')) {
        return [{ affectedRows: 1 }];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    const { status, data } = await requestJson('POST', '/api/auth/google', {
      accessToken: 'valid-google-access-token',
    });

    assert.equal(status, 200);
    assert.equal(data.user.email, 'liya.tesfaye@gmail.com');
    assert.equal(
      data.user.avatar,
      'https://lh3.googleusercontent.com/avatar.png'
    );
  });

  test('GET /api/auth/google/redirect builds official Google OAuth 2.0 consent URL', async () => {
    process.env.GOOGLE_CLIENT_ID = 'redirect-client.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'redirect-secret';

    const { status, headers } = await requestJson(
      'GET',
      '/api/auth/google/redirect?from=%2Fdashboard'
    );

    assert.equal(status, 302);
    const location = headers.get('location');
    assert.ok(location.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'));
    const parsed = new URL(location);
    assert.equal(
      parsed.searchParams.get('client_id'),
      'redirect-client.apps.googleusercontent.com'
    );
    assert.equal(parsed.searchParams.get('response_type'), 'code');
    assert.equal(parsed.searchParams.get('scope'), 'openid email profile');
    assert.ok(parsed.searchParams.get('state'));
  });
});
