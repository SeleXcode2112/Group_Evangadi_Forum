import { test, describe, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';

// The auth middleware needs a secret at import time.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const {
  parsePagination,
  escapeLike,
  buildMeta,
  assertCanChangeRole,
  assertCanChangeStatus,
  fillDailySeries,
  toExcerpt,
  parseDetails,
  ADMIN_DEFAULT_LIMIT,
  ADMIN_MAX_LIMIT,
} = await import('../service/admin.service.js');
const { hasRole } = await import('../../../middleware/require-role.js');
const { default: adminRoutes } = await import('../routes/admin.routes.js');
const { errorHandler } = await import('../../../middleware/error-handler.js');
const { db } = await import('../../../../db/config.js');

describe('hasRole', () => {
  test('ranks user < moderator < super_admin', () => {
    assert.equal(hasRole('user', 'moderator'), false);
    assert.equal(hasRole('moderator', 'moderator'), true);
    assert.equal(hasRole('super_admin', 'moderator'), true);
    assert.equal(hasRole('moderator', 'super_admin'), false);
  });

  test('unknown roles never pass', () => {
    assert.equal(hasRole('hacker', 'user'), false);
    assert.equal(hasRole(undefined, 'user'), false);
  });
});

describe('parsePagination', () => {
  test('uses defaults for missing or invalid values', () => {
    assert.deepEqual(parsePagination({}), {
      page: 1,
      limit: ADMIN_DEFAULT_LIMIT,
      offset: 0,
    });
    assert.deepEqual(parsePagination({ page: '-3', limit: 'abc' }), {
      page: 1,
      limit: ADMIN_DEFAULT_LIMIT,
      offset: 0,
    });
  });

  test('caps limit and computes offset', () => {
    assert.deepEqual(parsePagination({ page: '3', limit: '999' }), {
      page: 3,
      limit: ADMIN_MAX_LIMIT,
      offset: 2 * ADMIN_MAX_LIMIT,
    });
  });
});

describe('small helpers', () => {
  test('escapeLike escapes LIKE wildcards', () => {
    assert.equal(escapeLike('50%_a\\b'), '50\\%\\_a\\\\b');
  });

  test('buildMeta computes total pages', () => {
    assert.deepEqual(buildMeta({ page: 1, limit: 10 }, 25), {
      page: 1,
      limit: 10,
      total: 25,
      totalPages: 3,
    });
    assert.equal(buildMeta({ page: 1, limit: 10 }, 0).totalPages, 0);
  });

  test('toExcerpt collapses whitespace and truncates', () => {
    assert.equal(toExcerpt('  hello\n\n world  '), 'hello world');
    const long = toExcerpt('a'.repeat(300), 20);
    assert.equal(long.length, 20);
    assert.ok(long.endsWith('…'));
  });

  test('toExcerpt strips rich-text HTML and Markdown formatting', () => {
    assert.equal(
      toExcerpt('<p><strong>HTML</strong> stands for <strong>HyperText</strong>.</p>'),
      'HTML stands for HyperText.',
    );
    assert.equal(
      toExcerpt('<p>Line one</p><p>Line&nbsp;two &amp; <code>&lt;div&gt;</code></p>'),
      'Line one Line two & <div>',
    );
    assert.equal(
      toExcerpt('## Heading\n**Bold** and *italic* with [docs](https://example.com) and `code`'),
      'Heading Bold and italic with docs and code',
    );
  });

  test('parseDetails accepts objects, JSON strings and junk', () => {
    assert.deepEqual(parseDetails({ a: 1 }), { a: 1 });
    assert.deepEqual(parseDetails('{"a":1}'), { a: 1 });
    assert.deepEqual(parseDetails('not json'), {});
    assert.deepEqual(parseDetails(null), {});
  });

  test('fillDailySeries fills missing days with zero, oldest first', () => {
    const today = new Date(2026, 11, 6); // 6 Dec 2026
    const series = fillDailySeries([{ day: '2026-12-05', total: '4' }], 3, today);
    assert.deepEqual(series, [
      { date: '2026-12-04', count: 0 },
      { date: '2026-12-05', count: 4 },
      { date: '2026-12-06', count: 0 },
    ]);
  });
});

describe('assertCanChangeRole', () => {
  const admin = { id: 1, role: 'super_admin' };

  test('allows promoting a user to moderator', () => {
    assert.doesNotThrow(() =>
      assertCanChangeRole(admin, { id: 2, role: 'user' }, 'moderator', 1),
    );
  });

  test('blocks changing your own role', () => {
    assert.throws(
      () => assertCanChangeRole(admin, { id: 1, role: 'super_admin' }, 'user', 2),
      /own role/,
    );
  });

  test('blocks demoting the last super admin', () => {
    assert.throws(
      () => assertCanChangeRole(admin, { id: 2, role: 'super_admin' }, 'user', 1),
      /last super admin/,
    );
  });

  test('allows demoting a super admin when another remains', () => {
    assert.doesNotThrow(() =>
      assertCanChangeRole(admin, { id: 2, role: 'super_admin' }, 'moderator', 2),
    );
  });

  test('rejects unknown roles and no-op changes', () => {
    assert.throws(
      () => assertCanChangeRole(admin, { id: 2, role: 'user' }, 'owner', 1),
      /Role must be one of/,
    );
    assert.throws(
      () => assertCanChangeRole(admin, { id: 2, role: 'user' }, 'user', 1),
      /already/,
    );
  });
});

describe('assertCanChangeStatus', () => {
  test('moderator can suspend a regular user', () => {
    assert.doesNotThrow(() =>
      assertCanChangeStatus({ id: 1, role: 'moderator' }, { id: 2, role: 'user' }),
    );
  });

  test('moderator cannot suspend another moderator or a super admin', () => {
    for (const role of ['moderator', 'super_admin']) {
      assert.throws(
        () => assertCanChangeStatus({ id: 1, role: 'moderator' }, { id: 2, role }),
        error => error.statusCode === 403,
      );
    }
  });

  test('super admin can suspend a moderator but not another super admin', () => {
    const admin = { id: 1, role: 'super_admin' };
    assert.doesNotThrow(() => assertCanChangeStatus(admin, { id: 2, role: 'moderator' }));
    assert.throws(() => assertCanChangeStatus(admin, { id: 2, role: 'super_admin' }));
  });

  test('nobody can suspend themselves', () => {
    assert.throws(
      () => assertCanChangeStatus({ id: 1, role: 'super_admin' }, { id: 1, role: 'user' }),
      /own account/,
    );
  });
});

// HTTP-level checks for access control and validation (database stubbed).
describe('/api/admin (access control + validation)', () => {
  let server;
  let baseUrl;
  let currentAccount = { role: 'user', is_suspended: 0 };
  const token = jwt.sign(
    { id: 1, firstName: 'Test', lastName: 'Admin' },
    process.env.JWT_SECRET,
  );
  const request = (path, options = {}) =>
    fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });

  before(async () => {
    // authenticateUser's role lookup is the only query reached in these tests.
    mock.method(db, 'execute', async () => [[currentAccount]]);
    const app = express();
    app.use(express.json());
    app.use('/api/admin', adminRoutes);
    app.use(errorHandler);
    await new Promise(resolve => {
      server = app.listen(0, resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}/api/admin`;
  });

  after(() => {
    mock.restoreAll();
    server.close();
  });

  test('returns 401 without a token', async () => {
    const res = await fetch(`${baseUrl}/users`);
    assert.equal(res.status, 401);
  });

  test('returns 403 for a regular user', async () => {
    currentAccount = { role: 'user', is_suspended: 0 };
    const res = await request('/users');
    assert.equal(res.status, 403);
  });

  test('returns 403 for a suspended moderator', async () => {
    currentAccount = { role: 'moderator', is_suspended: 1 };
    const res = await request('/users');
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.match(body.msg, /suspended/);
  });

  test('moderator cannot change roles or read the audit log', async () => {
    currentAccount = { role: 'moderator', is_suspended: 0 };
    const roleRes = await request('/users/2/role', {
      method: 'PATCH',
      body: JSON.stringify({ role: 'moderator' }),
    });
    assert.equal(roleRes.status, 403);
    const logRes = await request('/audit-log');
    assert.equal(logRes.status, 403);
  });

  for (const [label, path, options] of [
    ['invalid role filter', '/users?role=owner', {}],
    ['limit too large', '/users?limit=500', {}],
    ['non-numeric user id', '/users/abc/status', { method: 'PATCH', body: '{"suspended":true}' }],
    ['non-boolean suspended', '/users/2/status', { method: 'PATCH', body: '{"suspended":"yes"}' }],
    ['unknown role value', '/users/2/role', { method: 'PATCH', body: '{"role":"owner"}' }],
    ['invalid question id', '/questions/0', { method: 'DELETE' }],
  ]) {
    test(`returns 400 for ${label}`, async () => {
      currentAccount = { role: 'super_admin', is_suspended: 0 };
      const res = await request(path, options);
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.ok(body.msg);
    });
  }
});
