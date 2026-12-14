export type StudyActivityType =
  | 'flashcard'
  | 'pronunciation'
  | 'dialogue'
  | 'tutor';

export interface DailyStudyLog {
  studyDate: string; // YYYY-MM-DD
  flashcardsReviewed: number;
  pronunciationChecks: number;
  dialoguesStudied: number;
  tutorTurns: number;
  totalActions: number;
  studyMinutes: number;
}

export interface DayCadencePoint {
  studyDate: string;
  shortLabel: string;
  totalActions: number;
  studyMinutes: number;
  isToday: boolean;
  metGoal: boolean;
}

export interface StudyStatsSummary {
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
  todayActions: number;
  todayMinutes: number;
  weeklyActions: number;
  weeklyMinutes: number;
  weeklyActiveDays: number;
  totalFlashcardsReviewed: number;
  totalPronunciationChecks: number;
  totalDialoguesStudied: number;
  last7Days: DayCadencePoint[];
}

export const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function toLocalDateKey(dateInput: Date | number = new Date()): string {
  const d = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shortWeekdayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return names[dt.getUTCDay()] ?? '';
}

export function createSeedStudyLogs(todayKey: string = toLocalDateKey()): DailyStudyLog[] {
  return [
    {
      studyDate: shiftDateKey(todayKey, -5),
      flashcardsReviewed: 6,
      pronunciationChecks: 1,
      dialoguesStudied: 1,
      tutorTurns: 0,
      totalActions: 8,
      studyMinutes: 12,
    },
    {
      studyDate: shiftDateKey(todayKey, -3),
      flashcardsReviewed: 10,
      pronunciationChecks: 2,
      dialoguesStudied: 2,
      tutorTurns: 2,
      totalActions: 16,
      studyMinutes: 22,
    },
    {
      studyDate: shiftDateKey(todayKey, -2),
      flashcardsReviewed: 8,
      pronunciationChecks: 1,
      dialoguesStudied: 1,
      tutorTurns: 1,
      totalActions: 11,
      studyMinutes: 16,
    },
    {
      studyDate: shiftDateKey(todayKey, -1),
      flashcardsReviewed: 12,
      pronunciationChecks: 2,
      dialoguesStudied: 2,
      tutorTurns: 2,
      totalActions: 18,
      studyMinutes: 25,
    },
  ];
}

export function applyStudyActivity(
  logs: DailyStudyLog[],
  studyDate: string,
  activityType: StudyActivityType,
  minutesDelta = 2,
): DailyStudyLog[] {
  if (!DATE_KEY_PATTERN.test(studyDate)) return logs;
  const safeMinutes = Math.max(0, Math.min(30, Math.round(minutesDelta)));
  const existing = logs.find((l) => l.studyDate === studyDate);

  const nextLog: DailyStudyLog = existing
    ? {
        ...existing,
        flashcardsReviewed:
          existing.flashcardsReviewed + (activityType === 'flashcard' ? 1 : 0),
        pronunciationChecks:
          existing.pronunciationChecks + (activityType === 'pronunciation' ? 1 : 0),
        dialoguesStudied:
          existing.dialoguesStudied + (activityType === 'dialogue' ? 1 : 0),
        tutorTurns: existing.tutorTurns + (activityType === 'tutor' ? 1 : 0),
        totalActions: existing.totalActions + 1,
        studyMinutes: existing.studyMinutes + safeMinutes,
      }
    : {
        studyDate,
        flashcardsReviewed: activityType === 'flashcard' ? 1 : 0,
        pronunciationChecks: activityType === 'pronunciation' ? 1 : 0,
        dialoguesStudied: activityType === 'dialogue' ? 1 : 0,
        tutorTurns: activityType === 'tutor' ? 1 : 0,
        totalActions: 1,
        studyMinutes: safeMinutes,
      };

  const withoutTarget = logs.filter((l) => l.studyDate !== studyDate);
  return [...withoutTarget, nextLog].sort((a, b) =>
    a.studyDate.localeCompare(b.studyDate),
  );
}

export function computeStudyStatsSummary(
  logs: DailyStudyLog[],
  dailyGoal: number,
  todayKey: string = toLocalDateKey(),
): StudyStatsSummary {
  const safeGoal = Math.max(1, Math.round(dailyGoal || 15));
  const byDate = new Map<string, DailyStudyLog>();
  for (const log of logs) {
    if (DATE_KEY_PATTERN.test(log.studyDate)) {
      byDate.set(log.studyDate, log);
    }
  }

  const todayLog = byDate.get(todayKey);
  const todayActions = todayLog?.totalActions ?? 0;
  const todayMinutes = todayLog?.studyMinutes ?? 0;
  const activeToday = todayActions > 0;

  // Current streak: count backwards from today if active today, else from yesterday
  let currentStreak = 0;
  let cursor = activeToday ? todayKey : shiftDateKey(todayKey, -1);
  while (true) {
    const entry = byDate.get(cursor);
    if (entry && entry.totalActions > 0) {
      currentStreak += 1;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }

  // Longest streak across all recorded active days
  const activeDates = Array.from(byDate.values())
    .filter((l) => l.totalActions > 0)
    .map((l) => l.studyDate)
    .sort((a, b) => a.localeCompare(b));

  let longestStreak = 0;
  let run = 0;
  for (let i = 0; i < activeDates.length; i++) {
    if (i === 0) {
      run = 1;
    } else if (shiftDateKey(activeDates[i - 1], 1) === activeDates[i]) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
  }

  // 7-day cadence ending today
  const last7Days: DayCadencePoint[] = [];
  let weeklyActions = 0;
  let weeklyMinutes = 0;
  let weeklyActiveDays = 0;

  for (let offset = -6; offset <= 0; offset++) {
    const dKey = shiftDateKey(todayKey, offset);
    const entry = byDate.get(dKey);
    const actions = entry?.totalActions ?? 0;
    const mins = entry?.studyMinutes ?? 0;
    weeklyActions += actions;
    weeklyMinutes += mins;
    if (actions > 0) weeklyActiveDays += 1;
    last7Days.push({
      studyDate: dKey,
      shortLabel: shortWeekdayLabel(dKey),
      totalActions: actions,
      studyMinutes: mins,
      isToday: offset === 0,
      metGoal: actions >= safeGoal,
    });
  }

  let totalFlashcardsReviewed = 0;
  let totalPronunciationChecks = 0;
  let totalDialoguesStudied = 0;
  for (const log of byDate.values()) {
    totalFlashcardsReviewed += log.flashcardsReviewed;
    totalPronunciationChecks += log.pronunciationChecks;
    totalDialoguesStudied += log.dialoguesStudied;
  }

  return {
    currentStreak,
    longestStreak,
    activeToday,
    todayActions,
    todayMinutes,
    weeklyActions,
    weeklyMinutes,
    weeklyActiveDays,
    totalFlashcardsReviewed,
    totalPronunciationChecks,
    totalDialoguesStudied,
    last7Days,
  };
}
