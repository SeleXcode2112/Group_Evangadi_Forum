import { test, describe, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const { db } = await import('../../../../db/config.js');
const { toggleAcceptedAnswerService } = await import('../service/answer.sevice.js');

describe('toggleAcceptedAnswerService reputation sync', () => {
  let answersState;
  let usersState;

  before(() => {
    mock.method(db, 'execute', async (sql, params = []) => {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('SELECT a.answer_id, a.question_id')) {
        const answerId = Number(params[0]);
        const ans = answersState.find((a) => a.answer_id === answerId);
        return [
          ans
            ? [
                {
                  answer_id: ans.answer_id,
                  question_id: ans.question_id,
                  solver_id: ans.user_id,
                  is_accepted: ans.is_accepted,
                  question_author_id: 1,
                },
              ]
            : [],
          [],
        ];
      }

      if (normalized.startsWith('SELECT answer_id, user_id FROM answers')) {
        const questionId = Number(params[0]);
        return [
          answersState.filter(
            (a) => a.question_id === questionId && a.is_accepted === 1,
          ),
          [],
        ];
      }

      if (normalized.startsWith('UPDATE answers SET is_accepted = FALSE WHERE answer_id = ?')) {
        const answerId = Number(params[0]);
        for (const a of answersState) {
          if (a.answer_id === answerId) a.is_accepted = 0;
        }
        return [{ affectedRows: 1 }, []];
      }

      if (normalized.startsWith('UPDATE answers SET is_accepted = FALSE WHERE question_id = ?')) {
        const questionId = Number(params[0]);
        for (const a of answersState) {
          if (a.question_id === questionId) a.is_accepted = 0;
        }
        return [{ affectedRows: 1 }, []];
      }

      if (normalized.startsWith('UPDATE answers SET is_accepted = TRUE WHERE answer_id = ?')) {
        const answerId = Number(params[0]);
        for (const a of answersState) {
          if (a.answer_id === answerId) a.is_accepted = 1;
        }
        return [{ affectedRows: 1 }, []];
      }

      if (normalized.startsWith('UPDATE users u SET u.reputation')) {
        for (const uid of params) {
          const acceptedCount = answersState.filter(
            (a) => a.user_id === Number(uid) && a.is_accepted === 1,
          ).length;
          usersState[Number(uid)] = acceptedCount * 15;
        }
        return [{ affectedRows: params.length }, []];
      }

      if (normalized.startsWith('SELECT user_id, COALESCE(reputation, 0) AS reputation FROM users')) {
        return [
          params.map((uid) => ({
            user_id: Number(uid),
            reputation: usersState[Number(uid)] ?? 0,
          })),
          [],
        ];
      }

      throw new Error(`Unexpected SQL in test: ${normalized}`);
    });
  });

  after(() => {
    mock.restoreAll();
  });

  test('does not double-count reputation when switching accepted answers by the same author', async () => {
    answersState = [
      { answer_id: 10, question_id: 100, user_id: 5, is_accepted: 0 },
      { answer_id: 11, question_id: 100, user_id: 5, is_accepted: 0 },
      { answer_id: 12, question_id: 100, user_id: 9, is_accepted: 0 },
    ];
    usersState = { 5: 0, 9: 0 };

    // 1. Accept user 5's first answer -> +15
    const r1 = await toggleAcceptedAnswerService({ answerId: 10, userId: 1 });
    assert.equal(r1.isAccepted, true);
    assert.equal(r1.solverReputation, 15);
    assert.deepEqual(r1.updatedReputations, { 5: 15 });

    // 2. Switch to user 5's second answer -> still 15 (not 30!)
    const r2 = await toggleAcceptedAnswerService({ answerId: 11, userId: 1 });
    assert.equal(r2.isAccepted, true);
    assert.equal(r2.solverReputation, 15);
    assert.deepEqual(r2.updatedReputations, { 5: 15 });

    // 3. Switch to user 9's answer -> user 5 drops to 0, user 9 becomes 15
    const r3 = await toggleAcceptedAnswerService({ answerId: 12, userId: 1 });
    assert.equal(r3.isAccepted, true);
    assert.equal(r3.solverReputation, 15);
    assert.deepEqual(r3.updatedReputations, { 5: 0, 9: 15 });

    // 4. Unaccept user 9's answer -> user 9 drops to 0
    const r4 = await toggleAcceptedAnswerService({ answerId: 12, userId: 1 });
    assert.equal(r4.isAccepted, false);
    assert.equal(r4.solverReputation, 0);
    assert.deepEqual(r4.updatedReputations, { 9: 0 });
  });
});
