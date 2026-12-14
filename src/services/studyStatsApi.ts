import { authFetch } from './firebase';
import type { DailyStudyLog, StudyActivityType } from '../utils/studyStats';
import type { LessonProgressRecord } from '../types';

export interface CloudStudySnapshot {
  dailyGoal: number;
  logs: DailyStudyLog[];
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchCloudStudyStats(): Promise<CloudStudySnapshot> {
  const res = await authFetch('/api/study-stats', { method: 'GET' });
  return parseJsonOrThrow<CloudStudySnapshot>(res);
}

export async function logCloudStudyActivity(params: {
  studyDate: string;
  activityType: StudyActivityType;
  minutesDelta?: number;
}): Promise<CloudStudySnapshot> {
  const res = await authFetch('/api/study-stats/activity', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow<CloudStudySnapshot>(res);
}

export async function updateCloudDailyGoal(dailyGoal: number): Promise<CloudStudySnapshot> {
  const res = await authFetch('/api/study-stats/goal', {
    method: 'PATCH',
    body: JSON.stringify({ dailyGoal }),
  });
  return parseJsonOrThrow<CloudStudySnapshot>(res);
}

export async function fetchCloudLessonProgress(): Promise<LessonProgressRecord[]> {
  const res = await authFetch('/api/progress', { method: 'GET' });
  const data = await parseJsonOrThrow<{ lessons: LessonProgressRecord[] }>(res);
  return data.lessons || [];
}

export async function saveCloudLessonProgress(
  lessonId: string,
  score: number,
): Promise<LessonProgressRecord[]> {
  const res = await authFetch('/api/progress/lesson', {
    method: 'POST',
    body: JSON.stringify({ lessonId, score }),
  });
  const data = await parseJsonOrThrow<{ lessons: LessonProgressRecord[] }>(res);
  return data.lessons || [];
}

