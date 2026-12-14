import React, { useMemo } from 'react';
import { CheckCircle2, Flame, Target, TrendingUp } from 'lucide-react';
import type { ExplanationLang } from '../types';
import {
  computeStudyStatsSummary,
  type DailyStudyLog,
} from '../utils/studyStats';
import { computeAverageScore } from '../utils/dialogueUtils';

interface StudyStatsWidgetProps {
  logs: DailyStudyLog[];
  dailyGoal: number;
  explanationLang: ExplanationLang;
  masteredCards: number;
  totalCards: number;
  dueCards: number;
  pronunciationScores: number[];
  statsError?: string;
  onChangeDailyGoal: (nextGoal: number) => void;
  onQuickCheckIn: () => void;
}

const GOAL_OPTIONS = [10, 15, 25, 40];

export function StudyStatsWidget({
  logs,
  dailyGoal,
  explanationLang,
  masteredCards,
  totalCards,
  dueCards,
  pronunciationScores,
  statsError,
  onChangeDailyGoal,
  onQuickCheckIn,
}: StudyStatsWidgetProps) {
  const summary = useMemo(
    () => computeStudyStatsSummary(logs, dailyGoal),
    [logs, dailyGoal],
  );

  const avgVoiceScore = useMemo(
    () => computeAverageScore(pronunciationScores),
    [pronunciationScores],
  );

  const goalPercent = Math.min(
    100,
    Math.round((summary.todayActions / Math.max(1, dailyGoal)) * 100),
  );

  const maxDayActions = useMemo(
    () =>
      Math.max(
        dailyGoal,
        ...summary.last7Days.map((d) => d.totalActions),
        6,
      ),
    [summary.last7Days, dailyGoal],
  );

  const copy = {
    vi: {
      sectionTitle: 'Chuỗi ngày học & Thống kê tiến độ',
      streakLabel: 'Chuỗi học liên tiếp',
      daysUnit: summary.currentStreak === 1 ? 'ngày' : 'ngày',
      bestLabel: 'Kỷ lục',
      activeToday: 'Đã ghi nhận hôm nay',
      extendToday: 'Hoàn thành 1 lượt học hôm nay để giữ chuỗi',
      goalLabel: 'Mục tiêu hôm nay',
      goalSelectLabel: 'Mục tiêu lượt học mỗi ngày',
      actionsUnit: 'lượt',
      masteryLabel: 'Thẻ đã thuộc',
      dueLabel: 'cần ôn',
      voiceLabel: 'Điểm phát âm TB',
      voiceEmpty: 'Chưa có lượt chấm',
      weeklyLabel: '7 ngày gần nhất',
      minutesUnit: 'phút',
      activeDaysUnit: 'ngày học',
      checkInBtn: 'Ghi nhận 1 lượt học',
    },
    en: {
      sectionTitle: 'Daily Streak & Study Statistics',
      streakLabel: 'Current Streak',
      daysUnit: summary.currentStreak === 1 ? 'day' : 'days',
      bestLabel: 'Best',
      activeToday: 'Active today',
      extendToday: 'Complete 1 study action today to extend',
      goalLabel: "Today's Goal",
      goalSelectLabel: 'Daily study goal target',
      actionsUnit: 'actions',
      masteryLabel: 'Cards Mastered',
      dueLabel: 'due',
      voiceLabel: 'Avg Voice Score',
      voiceEmpty: 'No voice checks yet',
      weeklyLabel: '7-Day Cadence',
      minutesUnit: 'min',
      activeDaysUnit: 'active days',
      checkInBtn: 'Log Study Check-In',
    },
    de: {
      sectionTitle: 'Lernserie & Lernstatistik',
      streakLabel: 'Aktuelle Serie',
      daysUnit: summary.currentStreak === 1 ? 'Tag' : 'Tage',
      bestLabel: 'Rekord',
      activeToday: 'Heute aktiv',
      extendToday: 'Heute 1 Übung abschließen, um die Serie zu halten',
      goalLabel: 'Tagesziel',
      goalSelectLabel: 'Tägliches Lernziel',
      actionsUnit: 'Schritte',
      masteryLabel: 'Gelernte Karten',
      dueLabel: 'fällig',
      voiceLabel: 'Aussprache-Schnitt',
      voiceEmpty: 'Noch keine Aufnahme',
      weeklyLabel: '7-Tage-Rhythmus',
      minutesUnit: 'Min.',
      activeDaysUnit: 'aktive Tage',
      checkInBtn: 'Lerneinheit protokollieren',
    },
  }[explanationLang];

  return (
    <section
      aria-label={copy.sectionTitle}
      className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-2xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EEF1F5] dark:border-[#1E293B]">
        <div className="flex items-center gap-2.5">
          <TrendingUp className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
          <h2 className="font-display text-base sm:text-lg font-semibold text-[#111827] dark:text-[#F8FAFC]">
            {copy.sectionTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>{copy.goalLabel}:</span>
            <select
              aria-label={copy.goalSelectLabel}
              value={dailyGoal}
              onChange={(e) => onChangeDailyGoal(Number(e.target.value))}
              className="px-2.5 py-1 text-xs font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-md focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA] tabular-nums"
            >
              {GOAL_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} {copy.actionsUnit}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onQuickCheckIn}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg transition-colors whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] dark:text-[#34D399]" aria-hidden="true" />
            {copy.checkInBtn}
          </button>
        </div>
      </div>

      {statsError && (
        <p role="alert" className="text-xs text-[#B91C1C] dark:text-[#F87171]">
          {statsError}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-5 items-stretch">
        {/* 1. Daily Streak */}
        <div className="lg:col-span-3 flex flex-col justify-between p-4 rounded-xl bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#EEF1F5] dark:border-[#1E293B]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{copy.streakLabel}</span>
            <Flame
              className={`w-4 h-4 ${
                summary.activeToday ? 'text-[#B45309] dark:text-[#FBBF24]' : 'text-[#94A3B8] dark:text-[#64748B]'
              }`}
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              data-testid="current-streak-value"
              className="font-display text-3xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums"
            >
              {summary.currentStreak}
            </span>
            <span className="text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1]">{copy.daysUnit}</span>
          </div>
          <div className="mt-2 pt-2 border-t border-[#E2E7EE] dark:border-[#1E293B] flex items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            <span className={summary.activeToday ? 'text-[#047857] dark:text-[#34D399] font-medium' : ''}>
              {summary.activeToday ? copy.activeToday : copy.extendToday}
            </span>
            <span className="font-mono tabular-nums shrink-0">
              {copy.bestLabel} {summary.longestStreak}d
            </span>
          </div>
        </div>

        {/* 2. Daily Goal Progress */}
        <div className="lg:col-span-3 flex flex-col justify-between p-4 rounded-xl bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#EEF1F5] dark:border-[#1E293B]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{copy.goalLabel}</span>
            <Target className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-display text-3xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums">
              <span data-testid="today-actions-value">{summary.todayActions}</span>
              <span className="text-base font-normal text-[#94A3B8] dark:text-[#64748B]">/{dailyGoal}</span>
            </p>
            <span className="font-mono text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] tabular-nums">
              {goalPercent}%
            </span>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-2 w-full bg-[#E2E7EE] dark:bg-[#1E293B] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  goalPercent >= 100 ? 'bg-[#047857] dark:bg-[#10B981]' : 'bg-[#1D4ED8] dark:bg-[#3B82F6]'
                }`}
                style={{ width: `${Math.max(goalPercent > 0 ? 6 : 0, goalPercent)}%` }}
              />
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              {summary.todayMinutes} {copy.minutesUnit} · {summary.weeklyMinutes} {copy.minutesUnit} / 7d
            </p>
          </div>
        </div>

        {/* 3. Mastery & Voice Metrics */}
        <div className="lg:col-span-3 flex flex-col justify-between p-4 rounded-xl bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#EEF1F5] dark:border-[#1E293B] space-y-3">
          <div>
            <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{copy.masteryLabel}</p>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums">
                {masteredCards}
                <span className="text-sm font-normal text-[#94A3B8] dark:text-[#64748B]">/{totalCards}</span>
              </span>
              <span className="text-xs text-[#B45309] dark:text-[#FBBF24] font-medium tabular-nums">
                {dueCards} {copy.dueLabel}
              </span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-[#E2E7EE] dark:border-[#1E293B]">
            <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{copy.voiceLabel}</p>
            {pronunciationScores.length > 0 ? (
              <p className="mt-0.5 font-display text-xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums">
                {avgVoiceScore}
                <span className="text-xs font-normal text-[#94A3B8] dark:text-[#64748B]">/100</span>
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">{copy.voiceEmpty}</p>
            )}
          </div>
        </div>

        {/* 4. 7-Day Activity Cadence */}
        <div className="lg:col-span-3 flex flex-col justify-between p-4 rounded-xl bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#EEF1F5] dark:border-[#1E293B]">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#64748B] dark:text-[#94A3B8]">{copy.weeklyLabel}</span>
            <span className="font-mono text-[11px] text-[#4B5563] dark:text-[#CBD5E1] tabular-nums">
              {summary.weeklyActiveDays}/7 {copy.activeDaysUnit}
            </span>
          </div>

          <div
            className="mt-3 grid grid-cols-7 gap-1.5 items-end h-[72px]"
            aria-label="Last 7 days study activity chart"
          >
            {summary.last7Days.map((day) => {
              const barPct =
                day.totalActions > 0
                  ? Math.max(18, Math.round((day.totalActions / maxDayActions) * 100))
                  : 8;
              return (
                <div
                  key={day.studyDate}
                  title={`${day.studyDate}: ${day.totalActions} ${copy.actionsUnit}`}
                  className="flex flex-col items-center gap-1.5 h-full justify-end"
                >
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      className={`w-full max-w-[18px] rounded-t-sm transition-all duration-300 ${
                        day.metGoal
                          ? 'bg-[#047857] dark:bg-[#10B981]'
                          : day.totalActions > 0
                            ? 'bg-[#1D4ED8] dark:bg-[#3B82F6]'
                            : 'bg-[#E2E7EE] dark:bg-[#1E293B]'
                      }`}
                      style={{ height: `${barPct}%` }}
                    />
                  </div>
                  <span
                    className={`font-mono text-[10px] leading-none ${
                      day.isToday
                        ? 'font-semibold text-[#111827] dark:text-[#F8FAFC] underline underline-offset-4 decoration-[#1D4ED8] dark:decoration-[#60A5FA]'
                        : 'text-[#64748B] dark:text-[#94A3B8]'
                    }`}
                  >
                    {day.shortLabel.slice(0, 2)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
