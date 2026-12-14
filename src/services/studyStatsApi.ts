import { authFetch } from './firebase';
import type { DailyStudyLog, StudyActivityType } from '../utils/studyStats';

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
