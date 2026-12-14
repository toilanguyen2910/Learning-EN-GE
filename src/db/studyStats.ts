import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { dailyStudyLogs, lessonProgress, users } from './schema.ts';
import type { DailyStudyLog, StudyActivityType } from '../utils/studyStats.ts';
import type { LessonProgressRecord } from '../types.ts';

export async function getOrCreateSqlUser(
  uid: string,
  email: string,
  displayName?: string,
) {
  const safeName = (displayName || email.split('@')[0] || 'Learner').trim().slice(0, 100);
  const safeEmail = (email || '').trim().slice(0, 200);
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email: safeEmail,
        displayName: safeName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: safeEmail,
          displayName: safeName,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserStudySnapshot(
  uid: string,
  email: string,
  displayName?: string,
): Promise<{ dailyGoal: number; logs: DailyStudyLog[] }> {
  const userRow = await getOrCreateSqlUser(uid, email, displayName);
  try {
    const rows = await db
      .select({
        studyDate: dailyStudyLogs.studyDate,
        flashcardsReviewed: dailyStudyLogs.flashcardsReviewed,
        pronunciationChecks: dailyStudyLogs.pronunciationChecks,
        dialoguesStudied: dailyStudyLogs.dialoguesStudied,
        tutorTurns: dailyStudyLogs.tutorTurns,
        totalActions: dailyStudyLogs.totalActions,
        studyMinutes: dailyStudyLogs.studyMinutes,
      })
      .from(dailyStudyLogs)
      .where(eq(dailyStudyLogs.userId, userRow.id))
      .orderBy(desc(dailyStudyLogs.studyDate))
      .limit(35);

    return {
      dailyGoal: userRow.dailyGoal,
      logs: rows.reverse(),
    };
  } catch (error) {
    console.error('Database study logs fetch failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function recordSqlStudyActivity(params: {
  uid: string;
  email: string;
  displayName?: string;
  studyDate: string;
  activityType: StudyActivityType;
  minutesDelta: number;
}): Promise<{ dailyGoal: number; logs: DailyStudyLog[] }> {
  const userRow = await getOrCreateSqlUser(params.uid, params.email, params.displayName);
  const flashDelta = params.activityType === 'flashcard' ? 1 : 0;
  const pronDelta = params.activityType === 'pronunciation' ? 1 : 0;
  const dialDelta = params.activityType === 'dialogue' ? 1 : 0;
  const tutorDelta = params.activityType === 'tutor' ? 1 : 0;
  const safeMinutes = Math.max(0, Math.min(30, Math.round(params.minutesDelta)));

  try {
    await db
      .insert(dailyStudyLogs)
      .values({
        userId: userRow.id,
        studyDate: params.studyDate,
        flashcardsReviewed: flashDelta,
        pronunciationChecks: pronDelta,
        dialoguesStudied: dialDelta,
        tutorTurns: tutorDelta,
        totalActions: 1,
        studyMinutes: safeMinutes,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [dailyStudyLogs.userId, dailyStudyLogs.studyDate],
        set: {
          flashcardsReviewed: sql`${dailyStudyLogs.flashcardsReviewed} + ${flashDelta}`,
          pronunciationChecks: sql`${dailyStudyLogs.pronunciationChecks} + ${pronDelta}`,
          dialoguesStudied: sql`${dailyStudyLogs.dialoguesStudied} + ${dialDelta}`,
          tutorTurns: sql`${dailyStudyLogs.tutorTurns} + ${tutorDelta}`,
          totalActions: sql`${dailyStudyLogs.totalActions} + 1`,
          studyMinutes: sql`${dailyStudyLogs.studyMinutes} + ${safeMinutes}`,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error('Database activity log upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }

  return getUserStudySnapshot(params.uid, params.email, params.displayName);
}

export async function updateSqlDailyGoal(params: {
  uid: string;
  email: string;
  displayName?: string;
  dailyGoal: number;
}): Promise<{ dailyGoal: number; logs: DailyStudyLog[] }> {
  const userRow = await getOrCreateSqlUser(params.uid, params.email, params.displayName);
  const boundedGoal = Math.max(5, Math.min(100, Math.round(params.dailyGoal)));

  try {
    await db
      .update(users)
      .set({
        dailyGoal: boundedGoal,
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, userRow.id), eq(users.uid, params.uid)));
  } catch (error) {
    console.error('Database daily goal update failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }

  return getUserStudySnapshot(params.uid, params.email, params.displayName);
}

export async function getUserLessonProgress(
  uid: string,
  email: string,
  displayName?: string,
): Promise<LessonProgressRecord[]> {
  const userRow = await getOrCreateSqlUser(uid, email, displayName);
  try {
    const rows = await db
      .select({
        lessonId: lessonProgress.lessonId,
        bestScore: lessonProgress.bestScore,
        completedAt: lessonProgress.completedAt,
      })
      .from(lessonProgress)
      .where(eq(lessonProgress.userId, userRow.id))
      .orderBy(desc(lessonProgress.completedAt));

    return rows.map((row) => ({
      lessonId: row.lessonId,
      bestScore: row.bestScore,
      completedAtMs: row.completedAt.getTime(),
    }));
  } catch (error) {
    console.error('Database lesson progress fetch failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertSqlLessonProgress(params: {
  uid: string;
  email: string;
  displayName?: string;
  lessonId: string;
  score: number;
}): Promise<LessonProgressRecord[]> {
  const userRow = await getOrCreateSqlUser(params.uid, params.email, params.displayName);
  const boundedScore = Math.max(0, Math.min(100, Math.round(params.score)));
  const safeLessonId = params.lessonId.trim().slice(0, 80);

  try {
    await db
      .insert(lessonProgress)
      .values({
        userId: userRow.id,
        lessonId: safeLessonId,
        bestScore: boundedScore,
        completedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [lessonProgress.userId, lessonProgress.lessonId],
        set: {
          bestScore: sql`GREATEST(${lessonProgress.bestScore}, ${boundedScore})`,
          completedAt: new Date(),
        },
      });
  } catch (error) {
    console.error('Database lesson progress upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }

  return getUserLessonProgress(params.uid, params.email, params.displayName);
}

