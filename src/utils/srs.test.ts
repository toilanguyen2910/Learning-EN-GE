import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateNextReview,
  computeDeckStats,
  createFlashcardRecord,
  DAY_MS,
  getDueCards,
  validateFlashcardInput,
} from './srs';

test('SM-2 schedules first Good review to 1 day and second to 6 days', () => {
  const baseTime = 1_700_000_000_000;
  const first = calculateNextReview(
    { easeFactor: 2.5, intervalDays: 0, repetitions: 0 },
    'good',
    baseTime,
  );
  assert.equal(first.intervalDays, 1);
  assert.equal(first.repetitions, 1);
  assert.equal(first.status, 'learning');
  assert.equal(first.nextReviewAt, baseTime + DAY_MS);

  const second = calculateNextReview(first, 'good', baseTime + DAY_MS);
  assert.equal(second.intervalDays, 6);
  assert.equal(second.repetitions, 2);
  assert.equal(second.status, 'learning');

  const third = calculateNextReview(second, 'good', baseTime + 7 * DAY_MS);
  assert.equal(third.intervalDays, 15);
  assert.equal(third.repetitions, 3);
  assert.equal(third.status, 'mastered');
});

test('SM-2 Again rating resets repetitions and lowers ease factor with 1.3 floor', () => {
  const baseTime = 1_700_000_000_000;
  const res = calculateNextReview(
    { easeFactor: 1.4, intervalDays: 12, repetitions: 4 },
    'again',
    baseTime,
  );
  assert.equal(res.repetitions, 0);
  assert.equal(res.intervalDays, 0);
  assert.equal(res.easeFactor, 1.3);
  assert.equal(res.status, 'learning');
  assert.equal(res.nextReviewAt, baseTime + 10 * 60 * 1000);
});

test('validateFlashcardInput rejects empty fields and accepts valid bilingual cards', () => {
  const empty = validateFlashcardInput({ german: '  ', english: '' });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.german);
  assert.ok(empty.errors.english);

  const valid = validateFlashcardInput({
    german: 'die Brücke',
    english: 'the bridge',
    gender: 'die',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('computeDeckStats and getDueCards accurately partition deck statuses', () => {
  const now = 2_000_000_000_000;
  const c1 = createFlashcardRecord({ german: 'der Kaffee', english: 'coffee', gender: 'der' }, now);
  const c2 = {
    ...createFlashcardRecord({ german: 'der Zug', english: 'train', gender: 'der' }, now),
    status: 'mastered' as const,
    nextReviewAt: now + 5 * DAY_MS,
  };
  const c3 = {
    ...createFlashcardRecord({ german: 'entschuldigung', english: 'excuse me' }, now),
    status: 'learning' as const,
    nextReviewAt: now - 1000,
  };

  const stats = computeDeckStats([c1, c2, c3], now);
  assert.equal(stats.total, 3);
  assert.equal(stats.dueNow, 2);
  assert.equal(stats.masteredCount, 1);
  assert.equal(stats.masteryPercent, 33);

  const due = getDueCards([c1, c2, c3], now);
  assert.equal(due.length, 2);
  assert.equal(due[0].id, c3.id);
});
