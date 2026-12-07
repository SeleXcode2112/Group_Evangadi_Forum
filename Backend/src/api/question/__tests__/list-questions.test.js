import { test, describe, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';

// The auth middleware needs a secret at import time.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const {
  parseListQuestionsQuery,
  escapeLike,
  buildListQuestionsQuery,
  mapQuestionRow,
  LIST_QUESTIONS_DEFAULT_LIMIT,
} = await import('../service/question.service.js');
const { default: questionRoutes } = await import(
  '../routes/question.routes.js'
);
const { db } = await import('../../../../db/config.js');
const { errorHandler } = await import('../../../middleware/error-handler.js');

describe('parseListQuestionsQuery', () => {
  test('uses defaults when nothing is given', () => {
    assert.deepEqual(parseListQuestionsQuery({}), {
      keyword: '',
      mine: false,
      page: 1,
      limit: LIST_QUESTIONS_DEFAULT_LIMIT,
    });
  });

  test('trims keyword and parses mine/page/limit', () => {
    assert.deepEqual(
      parseListQuestionsQuery({
        q: '  react hooks ',
        mine: 'true',
        page: '3',
        limit: '10',
      }),
      { keyword: 'react hooks', mine: true, page: 3, limit: 10 },
    );
  });

  test('mine is only true for the exact string "true"', () => {
    assert.equal(parseListQuestionsQuery({ mine: 'false' }).mine, false);
    assert.equal(parseListQuestionsQuery({ mine: '1' }).mine, false);
  });
});

describe('escapeLike', () => {
  test('escapes %, _ and backslash', () => {
    assert.equal(escapeLike('50%_off\\'), '50\\%\\_off\\\\');
  });
});

describe('buildListQuestionsQuery', () => {
  test('no filters: no WHERE clause, no params', () => {
    const { listSql, countSql, params } = buildListQuestionsQuery({
      keyword: '',
      mine: false,
      userId: 7,
      page: 1,
      limit: 20,
    });
    // (the answer_count subquery has its own WHERE, so check the outer filters)
    assert.doesNotMatch(listSql, /q\.user_id = \?|LIKE/);
    assert.doesNotMatch(countSql, /WHERE/);
    assert.deepEqual(params, []);
    assert.match(listSql, /LIMIT 20 OFFSET 0/);
  });

  test('mine filter adds user_id condition', () => {
    const { listSql, params } = buildListQuestionsQuery({
      keyword: '',
      mine: true,
      userId: 7,
      page: 1,
      limit: 20,
    });
    assert.match(listSql, /WHERE q\.user_id = \?/);
    assert.deepEqual(params, [7]);
  });

  test('keyword + mine combine with AND, keyword is escaped', () => {
    const { listSql, countSql, params } = buildListQuestionsQuery({
      keyword: '100%',
      mine: true,
      userId: 7,
      page: 3,
      limit: 10,
    });
    assert.match(
      listSql,
      /WHERE q\.user_id = \? AND \(q\.title LIKE \? OR q\.content LIKE \?\)/,
    );
    assert.match(countSql, /WHERE q\.user_id = \? AND/);
    assert.deepEqual(params, [7, '%100\\%%', '%100\\%%']);
    assert.match(listSql, /LIMIT 10 OFFSET 20/);
  });

  test('keyword never appears directly in the SQL text', () => {
    const { listSql } = buildListQuestionsQuery({
      keyword: "'; DROP TABLE users; --",
      mine: false,
      page: 1,
      limit: 20,
    });
    assert.doesNotMatch(listSql, /DROP TABLE/);
  });

  test('date range adds inclusive created_at >= ? and <= ? conditions', () => {
    const { listSql, countSql, params } = buildListQuestionsQuery({
      startDate: '2026-12-01',
      endDate: '2026-12-02',
      page: 1,
      limit: 20,
    });
    assert.match(listSql, /q\.created_at >= \? AND q\.created_at <= \?/);
    assert.match(countSql, /q\.created_at >= \? AND q\.created_at <= \?/);
    assert.equal(params.length, 2);
    assert.ok(params[0] instanceof Date);
    assert.ok(params[1] instanceof Date);
    assert.ok(params[0] < params[1]);
  });
});

describe('mapQuestionRow', () => {
  test('maps snake_case row into API shape', () => {
    const createdAt = new Date('2026-01-01T00:00:00Z');
    assert.deepEqual(
      mapQuestionRow({
        question_hash: 'abc123',
        title: 'How do I use useEffect?',
        content_preview: 'I am trying to...',
        answer_count: '2',
        created_at: createdAt,
        updated_at: createdAt,
        user_id: 7,
        first_name: 'Abebe',
        last_name: 'Kebede',
      }),
      {
        questionHash: 'abc123',
        title: 'How do I use useEffect?',
        contentPreview: 'I am trying to...',
        answerCount: 2,
        createdAt,
        updatedAt: createdAt,
        author: { id: 7, firstName: 'Abebe', lastName: 'Kebede' },
      },
    );
  });
});

// HTTP-level checks for the parts that run before the database is touched.
describe('GET /api/questions (auth + validation)', () => {
  let server;
  let baseUrl;
  const token = jwt.sign(
    { id: 1, firstName: 'Test', lastName: 'User' },
    process.env.JWT_SECRET,
  );

  before(async () => {
    // authenticateUser loads role/suspension from the DB; stub that lookup
    // so these tests stay database-free.
    mock.method(db, 'execute', async () => [[{ role: 'user', is_suspended: 0 }]]);

    const app = express();
    app.use('/api/questions', questionRoutes);
    app.use(errorHandler);
    await new Promise(resolve => {
      server = app.listen(0, resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}/api/questions`;
  });

  after(() => {
    mock.restoreAll();
    server.close();
  });

  test('returns 401 without a token', async () => {
    const res = await fetch(baseUrl);
    assert.equal(res.status, 401);
  });

  test('returns 401 with an invalid token', async () => {
    const res = await fetch(baseUrl, {
      headers: { Authorization: 'Bearer not-a-real-token' },
    });
    assert.equal(res.status, 401);
  });

  for (const [label, qs] of [
    ['invalid mine value', 'mine=yes'],
    ['page = 0', 'page=0'],
    ['limit too large', 'limit=500'],
    ['keyword too long', `q=${'a'.repeat(201)}`],
    ['invalid startDate format', 'startDate=not-a-date'],
    ['invalid calendar date', 'endDate=2026-02-31'],
    ['startDate after endDate', 'startDate=2026-12-05&endDate=2026-12-01'],
  ]) {
    test(`returns 400 for ${label}`, async () => {
      const res = await fetch(`${baseUrl}?${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.ok(body.msg);
    });
  }
});
