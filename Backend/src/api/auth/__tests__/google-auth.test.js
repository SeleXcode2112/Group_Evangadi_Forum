import { test, describe, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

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
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json();
    return { status: res.status, data };
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

describe('Google Auth API', () => {
  const originalClientId = process.env.GOOGLE_CLIENT_ID;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    delete process.env.GOOGLE_CLIENT_ID;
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
    if (originalNodeEnv !== undefined) {
      process.env.NODE_ENV = originalNodeEnv;
    } else {
      delete process.env.NODE_ENV;
    }
  });

  test('GET /api/auth/google/config reports local fallback when GOOGLE_CLIENT_ID is unset', async () => {
    const { status, data } = await requestJson('GET', '/api/auth/google/config');
    assert.equal(status, 200);
    assert.equal(data.success, true);
    assert.equal(data.googleOAuthEnabled, false);
    assert.equal(data.clientId, null);
    assert.equal(data.localFallbackEnabled, true);
  });

  test('POST /api/auth/google requires password in local Gmail mode', async () => {
    const { status, data } = await requestJson('POST', '/api/auth/google', {
      mode: 'local',
      email: 'abebe.kebede@gmail.com',
    });

    assert.equal(status, 400);
    assert.match(data.msg, /password is required/i);
  });

  test('POST /api/auth/google provisions a new Gmail user with password in local fallback mode and returns JWT', async () => {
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
      mode: 'local',
      email: 'abebe.kebede@gmail.com',
      password: 'SecretPassword123',
    });

    assert.equal(status, 200);
    assert.equal(data.success, true);
    assert.equal(data.user.id, 42);
    assert.equal(data.user.firstName, 'Abebe');
    assert.equal(data.user.lastName, 'Kebede');
    assert.equal(data.user.email, 'abebe.kebede@gmail.com');

    const decoded = jwt.verify(data.token, process.env.JWT_SECRET);
    assert.equal(decoded.id, 42);
    assert.equal(executeMock.mock.callCount(), 2);
  });

  test('POST /api/auth/google rejects wrong password for existing Gmail user', async () => {
    const passwordHash = await bcrypt.hash('CorrectPass123', 10);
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
              password_hash: passwordHash,
              role: 'user',
              is_suspended: 0,
            },
          ],
        ];
      }
      return [[]];
    });

    const { status, data } = await requestJson('POST', '/api/auth/google', {
      mode: 'local',
      email: 'sara@gmail.com',
      password: 'WrongPassword',
    });

    assert.equal(status, 401);
    assert.match(data.msg, /invalid email or password/i);
  });

  test('POST /api/auth/google blocks suspended accounts after password verification', async () => {
    const passwordHash = await bcrypt.hash('Secret123', 10);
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
              password_hash: passwordHash,
              role: 'user',
              is_suspended: 1,
            },
          ],
        ];
      }
      return [[]];
    });

    const { status, data } = await requestJson('POST', '/api/auth/google', {
      mode: 'local',
      email: 'sara@gmail.com',
      password: 'Secret123',
    });

    assert.equal(status, 403);
    assert.match(data.msg, /suspended/i);
  });

  test('POST /api/auth/google verifies accessToken against Google userinfo when provided', async () => {
    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith('https://www.googleapis.com/oauth2/v3/userinfo')) {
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
      'https://lh3.googleusercontent.com/avatar.png',
    );
  });
});
