import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStudyActivity,
  computeStudyStatsSummary,
  createSeedStudyLogs,
  shiftDateKey,
} from './studyStats';

test('computeStudyStatsSummary preserves yesterday streak until today is logged and increments on today activity', () => {
  const today = '2026-12-13';
  const seed = createSeedStudyLogs(today);

  const before = computeStudyStatsSummary(seed, 15, today);
  assert.equal(before.activeToday, false);
  assert.equal(before.currentStreak, 3);
  assert.equal(before.longestStreak, 3);
  assert.equal(before.last7Days.length, 7);
  assert.equal(before.last7Days[6].isToday, true);
  assert.equal(before.last7Days[6].totalActions, 0);

  const after = applyStudyActivity(seed, today, 'flashcard', 2);
  const summaryAfter = computeStudyStatsSummary(after, 15, today);
  assert.equal(summaryAfter.activeToday, true);
  assert.equal(summaryAfter.currentStreak, 4);
  assert.equal(summaryAfter.longestStreak, 4);
  assert.equal(summaryAfter.todayActions, 1);
  assert.equal(summaryAfter.todayMinutes, 2);
});

test('computeStudyStatsSummary resets currentStreak to 0 when gap exceeds 1 day while preserving longestStreak', () => {
  const today = '2026-12-13';
  const logs = [
    {
      studyDate: shiftDateKey(today, -6),
      flashcardsReviewed: 5,
      pronunciationChecks: 0,
      dialoguesStudied: 0,
      tutorTurns: 0,
      totalActions: 5,
      studyMinutes: 8,
    },
    {
      studyDate: shiftDateKey(today, -5),
      flashcardsReviewed: 6,
      pronunciationChecks: 1,
      dialoguesStudied: 0,
      tutorTurns: 0,
      totalActions: 7,
      studyMinutes: 10,
    },
  ];

  const summary = computeStudyStatsSummary(logs, 10, today);
  assert.equal(summary.currentStreak, 0);
  assert.equal(summary.longestStreak, 2);
  assert.equal(summary.weeklyActiveDays, 2);
});

test('applyStudyActivity rejects malformed date keys safely', () => {
  const logs = createSeedStudyLogs('2026-12-13');
  const unchanged = applyStudyActivity(logs, 'invalid-date', 'dialogue', 5);
  assert.equal(unchanged.length, logs.length);
});
