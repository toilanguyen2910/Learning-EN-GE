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
      className="bg-white border border-[#E2E7EE] rounded-2xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EEF1F5]">
        <div className="flex items-center gap-2.5">
          <TrendingUp className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
          <h2 className="font-display text-base sm:text-lg font-semibold text-[#111827]">
            {copy.sectionTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#64748B]">
            <span>{copy.goalLabel}:</span>
            <select
              aria-label={copy.goalSelectLabel}
              value={dailyGoal}
              onChange={(e) => onChangeDailyGoal(Number(e.target.value))}
              className="px-2.5 py-1 text-xs font-medium text-[#111827] bg-[#F7F8FA] border border-[#E2E7EE] rounded-md focus:bg-white focus:outline-none focus:border-[#1D4ED8] tabular-nums"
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] bg-[#EFF2F7] hover:bg-[#E2E7EE] rounded-lg transition-colors whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
            {copy.checkInBtn}
          </button>
        </div>
      </div>

      {statsError && (
        <p role="alert" className="text-xs text-[#B91C1C]">
          {statsError}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-5 items-stretch">
        {/* 1. Daily Streak */}
        <div className="lg:col-span-3 flex flex-col justify-between p-4 rounded-xl bg-[#F7F8FA] border border-[#EEF1F5]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#64748B]">{copy.streakLabel}</span>
            <Flame
              className={`w-4 h-4 ${
                summary.activeToday ? 'text-[#B45309]' : 'text-[#94A3B8]'
              }`}
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              data-testid="current-streak-value"
              className="font-display text-3xl font-bold text-[#111827] tabular-nums"
            >
              {summary.currentStreak}
            </span>
            <span className="text-xs font-medium text-[#4B5563]">{copy.daysUnit}</span>
          </div>
          <div className="mt-2 pt-2 border-t border-[#E2E7EE] flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <span className={summary.activeToday ? 'text-[#047857] font-medium' : ''}>
              {summary.activeToday ? copy.activeToday : copy.extendToday}
            </span>
            <span className="font-mono tabular-nums shrink-0">
              {copy.bestLabel} {summary.longestStreak}d
            </span>
          </div>
        </div>

        {/* 2. Daily Goal Progress */}
        <div className="lg:col-span-3 flex flex-col justify-between p-4 rounded-xl bg-[#F7F8FA] border border-[#EEF1F5]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#64748B]">{copy.goalLabel}</span>
            <Target className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-display text-3xl font-bold text-[#111827] tabular-nums">
              <span data-testid="today-actions-value">{summary.todayActions}</span>
              <span className="text-base font-normal text-[#94A3B8]">/{dailyGoal}</span>
            </p>
            <span className="font-mono text-xs font-medium text-[#1D4ED8] tabular-nums">
              {goalPercent}%
            </span>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-2 w-full bg-[#E2E7EE] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  goalPercent >= 100 ? 'bg-[#047857]' : 'bg-[#1D4ED8]'
                }`}
                style={{ width: `${Math.max(goalPercent > 0 ? 6 : 0, goalPercent)}%` }}
              />
            </div>
            <p className="text-[11px] text-[#64748B] tabular-nums">
              {summary.todayMinutes} {copy.minutesUnit} · {summary.weeklyMinutes} {copy.minutesUnit} / 7d
            </p>
          </div>
        </div>

        {/* 3. Mastery & Voice Metrics */}
        <div className="lg:col-span-3 flex flex-col justify-between p-4 rounded-xl bg-[#F7F8FA] border border-[#EEF1F5] space-y-3">
          <div>
            <p className="text-xs font-medium text-[#64748B]">{copy.masteryLabel}</p>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold text-[#111827] tabular-nums">
                {masteredCards}
                <span className="text-sm font-normal text-[#94A3B8]">/{totalCards}</span>
              </span>
              <span className="text-xs text-[#B45309] font-medium tabular-nums">
                {dueCards} {copy.dueLabel}
              </span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-[#E2E7EE]">
            <p className="text-xs font-medium text-[#64748B]">{copy.voiceLabel}</p>
            {pronunciationScores.length > 0 ? (
              <p className="mt-0.5 font-display text-xl font-bold text-[#111827] tabular-nums">
                {avgVoiceScore}
                <span className="text-xs font-normal text-[#94A3B8]">/100</span>
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#64748B]">{copy.voiceEmpty}</p>
            )}
          </div>
        </div>

        {/* 4. 7-Day Activity Cadence */}
        <div className="lg:col-span-3 flex flex-col justify-between p-4 rounded-xl bg-[#F7F8FA] border border-[#EEF1F5]">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#64748B]">{copy.weeklyLabel}</span>
            <span className="font-mono text-[11px] text-[#4B5563] tabular-nums">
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
                          ? 'bg-[#047857]'
                          : day.totalActions > 0
                            ? 'bg-[#1D4ED8]'
                            : 'bg-[#E2E7EE]'
                      }`}
                      style={{ height: `${barPct}%` }}
                    />
                  </div>
                  <span
                    className={`font-mono text-[10px] leading-none ${
                      day.isToday
                        ? 'font-semibold text-[#111827] underline underline-offset-4 decoration-[#1D4ED8]'
                        : 'text-[#64748B]'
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
