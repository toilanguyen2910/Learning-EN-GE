import type { CourseLesson, LessonProgressRecord } from '../types';

export interface CurriculumStats {
  completedCount: number;
  totalLessons: number;
  completionPercent: number;
  totalXp: number;
  byLevel: Record<'A1' | 'A2' | 'B1' | 'B2', { completed: number; total: number }>;
  nextRecommendedLessonId: string | null;
}

export function calculateQuizScorePercent(correctCount: number, totalQuestions: number): number {
  if (totalQuestions <= 0) return 0;
  const clampedCorrect = Math.max(0, Math.min(totalQuestions, Math.round(correctCount)));
  return Math.round((clampedCorrect / totalQuestions) * 100);
}

export function upsertLessonCompletion(
  records: LessonProgressRecord[],
  lessonId: string,
  score: number,
  nowMs: number = Date.now(),
): LessonProgressRecord[] {
  const cleanId = lessonId.trim();
  if (!cleanId) return records;
  const boundedScore = Math.max(0, Math.min(100, Math.round(score)));
  const existing = records.find((r) => r.lessonId === cleanId);

  if (existing) {
    return records.map((r) =>
      r.lessonId === cleanId
        ? {
            ...r,
            bestScore: Math.max(r.bestScore, boundedScore),
            completedAtMs: nowMs,
          }
        : r,
    );
  }

  return [
    ...records,
    {
      lessonId: cleanId,
      bestScore: boundedScore,
      completedAtMs: nowMs,
    },
  ];
}

export function computeCurriculumStats(
  lessons: CourseLesson[],
  records: LessonProgressRecord[],
): CurriculumStats {
  const completedIds = new Set(records.map((r) => r.lessonId));
  const byLevel: CurriculumStats['byLevel'] = {
    A1: { completed: 0, total: 0 },
    A2: { completed: 0, total: 0 },
    B1: { completed: 0, total: 0 },
    B2: { completed: 0, total: 0 },
  };

  let completedCount = 0;
  let nextRecommendedLessonId: string | null = null;

  for (const lesson of lessons) {
    byLevel[lesson.cefrLevel].total += 1;
    if (completedIds.has(lesson.id)) {
      byLevel[lesson.cefrLevel].completed += 1;
      completedCount += 1;
    } else if (!nextRecommendedLessonId) {
      nextRecommendedLessonId = lesson.id;
    }
  }

  const totalLessons = lessons.length;
  const completionPercent =
    totalLessons === 0 ? 0 : Math.round((completedCount / totalLessons) * 100);

  const totalXp = records.reduce((sum, r) => sum + 50 + Math.round(r.bestScore * 0.5), 0);

  return {
    completedCount,
    totalLessons,
    completionPercent,
    totalXp,
    byLevel,
    nextRecommendedLessonId,
  };
}
