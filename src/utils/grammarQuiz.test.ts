import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_LESSONS } from '../data/curriculumData';
import {
  calculateQuizScorePercent,
  computeCurriculumStats,
  upsertLessonCompletion,
} from './grammarQuiz';

test('calculateQuizScorePercent computes bounded integer percentages', () => {
  assert.equal(calculateQuizScorePercent(3, 3), 100);
  assert.equal(calculateQuizScorePercent(2, 3), 67);
  assert.equal(calculateQuizScorePercent(0, 0), 0);
  assert.equal(calculateQuizScorePercent(5, 3), 100);
});

test('upsertLessonCompletion keeps best score and avoids duplicate lesson records', () => {
  const first = upsertLessonCompletion([], 'a1-greetings-bridge', 80, 1000);
  assert.equal(first.length, 1);
  assert.equal(first[0].bestScore, 80);

  const lowerRetry = upsertLessonCompletion(first, 'a1-greetings-bridge', 60, 2000);
  assert.equal(lowerRetry.length, 1);
  assert.equal(lowerRetry[0].bestScore, 80);

  const higherRetry = upsertLessonCompletion(lowerRetry, 'a1-greetings-bridge', 100, 3000);
  assert.equal(higherRetry.length, 1);
  assert.equal(higherRetry[0].bestScore, 100);
});

test('computeCurriculumStats aggregates CEFR levels and next recommended lesson', () => {
  const initial = computeCurriculumStats(COURSE_LESSONS, []);
  assert.equal(initial.totalLessons, 8);
  assert.equal(initial.completedCount, 0);
  assert.equal(initial.nextRecommendedLessonId, COURSE_LESSONS[0].id);

  const afterTwo = computeCurriculumStats(COURSE_LESSONS, [
    { lessonId: COURSE_LESSONS[0].id, bestScore: 100, completedAtMs: 1000 },
    { lessonId: COURSE_LESSONS[1].id, bestScore: 80, completedAtMs: 2000 },
  ]);
  assert.equal(afterTwo.completedCount, 2);
  assert.equal(afterTwo.byLevel.A1.completed, 2);
  assert.equal(afterTwo.completionPercent, 25);
  assert.equal(afterTwo.nextRecommendedLessonId, COURSE_LESSONS[2].id);
  assert.equal(afterTwo.totalXp, 190);
});
