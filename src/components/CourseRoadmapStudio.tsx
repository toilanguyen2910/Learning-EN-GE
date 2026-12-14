import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  MessageSquare,
  Mic,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import type {
  CourseLesson,
  ExplanationLang,
  LessonProgressRecord,
  PracticeLang,
  StudioTab,
} from '../types';
import { playNativeSpeech } from '../services/geminiApi';
import { computeCurriculumStats } from '../utils/grammarQuiz';

interface CourseRoadmapStudioProps {
  lessons: CourseLesson[];
  progressRecords: LessonProgressRecord[];
  explanationLang: ExplanationLang;
  dialogueCount: number;
  grammarModuleCount: number;
  flashcardCount: number;
  dueCardCount: number;
  onCompleteLesson: (lessonId: string, score: number) => void;
  onNavigateTab: (tab: StudioTab) => void;
  onOpenDialogue: (dialogueId: string) => void;
  onOpenGrammarModule: (moduleId: string) => void;
  onOpenFlashcardCategory: (category: string) => void;
}

const LEVELS: Array<'ALL' | 'A1' | 'A2' | 'B1' | 'B2'> = ['ALL', 'A1', 'A2', 'B1', 'B2'];

const COPY = {
  vi: {
    launchpadTitle: '4 Trụ cột Luyện Song Ngữ EN ↔ DE',
    launchpadSubtitle: 'Học có lộ trình rõ ràng từ nền tảng A1 đến giao tiếp công việc B2.',
    skillDialogues: 'Hội thoại đời thực',
    skillDialoguesDesc: 'Tình huống song ngữ có chế độ đóng vai & IPA',
    skillGrammar: 'Phòng Ngữ pháp Đối chiếu',
    skillGrammarDesc: 'Bảng so sánh 4 Cách, V2, Thì & bài tập AI',
    skillFlashcards: 'Flashcard SM-2 Thông minh',
    skillFlashcardsDesc: 'Ôn lặp lại ngắt quãng & kiểm tra trắc nghiệm',
    skillSpeak: 'Luyện Nói & Gia sư AI',
    skillSpeakDesc: 'Chấm điểm phát âm từng từ & hội thoại tự do',
    roadmapTitle: 'Lộ trình Học chuẩn CEFR (A1 → B2)',
    roadmapSubtitle: 'Chọn từng bài học để nghe từ vựng mẫu, nắm trọng tâm ngữ pháp và làm kiểm tra nhanh.',
    completedLabel: 'Hoàn thành',
    xpLabel: 'Điểm kinh nghiệm',
    allLevels: 'Tất cả',
    unitPrefix: 'Bài',
    minutesShort: 'phút',
    nextUp: 'Gợi ý học tiếp',
    doneBadge: 'Đã đạt',
    keyVocabTitle: 'Từ vựng & Mẫu câu Trọng tâm',
    grammarSpotlightTitle: 'Trọng tâm Ngữ pháp Đối chiếu EN ↔ DE',
    quickCheckTitle: 'Kiểm tra Nhanh để Hoàn thành Bài học',
    correctToast: 'Chính xác! Đã lưu tiến độ bài học và cộng XP.',
    wrongToast: 'Chưa đúng — xem lại giải thích ngắn bên dưới và thử lại nhé.',
    tryAgain: 'Thử chọn lại',
    nextLesson: 'Chuyển sang bài tiếp theo',
    practiceLinksTitle: 'Thực hành sâu ngay cho bài này',
    openDialogue: 'Mở hội thoại liên quan',
    openGrammar: 'Học bảng ngữ pháp đầy đủ',
    openCards: 'Ôn bộ Flashcard chủ đề này',
    unitsWord: 'bài',
    cardsDue: 'thẻ cần ôn',
    dialoguesUnit: 'tình huống',
    modulesUnit: 'chuyên đề',
    drillsUnit: 'bài luyện nói',
  },
  en: {
    launchpadTitle: '4 Pillars of Bilingual EN ↔ DE Mastery',
    launchpadSubtitle: 'Move seamlessly from structured A1 foundations to confident B2 workplace fluency.',
    skillDialogues: 'Real-Life Dialogues',
    skillDialoguesDesc: 'Parallel EN–DE scenes with Roleplay mode & IPA',
    skillGrammar: 'Comparative Grammar Lab',
    skillGrammarDesc: 'Reference tables for 4 Cases, V2, Tenses & AI quizzes',
    skillFlashcards: 'Smart SM-2 Flashcards',
    skillFlashcardsDesc: 'Spaced repetition deck & multiple-choice quick quiz',
    skillSpeak: 'Speaking & AI Tutor',
    skillSpeakDesc: 'Word-level voice scoring & multi-persona AI chat',
    roadmapTitle: 'Structured CEFR Curriculum (A1 → B2)',
    roadmapSubtitle: 'Work through each unit with native audio vocabulary, comparative grammar notes, and a mastery check.',
    completedLabel: 'Completed',
    xpLabel: 'Curriculum XP',
    allLevels: 'All Levels',
    unitPrefix: 'Unit',
    minutesShort: 'min',
    nextUp: 'Recommended next',
    doneBadge: 'Completed',
    keyVocabTitle: 'Key Bilingual Vocabulary & Phrases',
    grammarSpotlightTitle: 'EN ↔ DE Grammar Spotlight',
    quickCheckTitle: 'Quick Mastery Check',
    correctToast: 'Spot on! Lesson marked complete and XP awarded.',
    wrongToast: 'Not quite — review the grammar spotlight and give it another try.',
    tryAgain: 'Try Again',
    nextLesson: 'Continue to Next Unit',
    practiceLinksTitle: 'Reinforce This Unit Across the Studio',
    openDialogue: 'Practice linked dialogue',
    openGrammar: 'Open full grammar reference',
    openCards: 'Study matching flashcards',
    unitsWord: 'units',
    cardsDue: 'due now',
    dialoguesUnit: 'scenarios',
    modulesUnit: 'modules',
    drillsUnit: 'voice drills',
  },
  de: {
    launchpadTitle: '4 Säulen für Englisch & Deutsch',
    launchpadSubtitle: 'Strukturiert von A1-Grundlagen bis zu sicherer B2-Alltags- und Berufskommunikation.',
    skillDialogues: 'Alltagsdialoge',
    skillDialoguesDesc: 'Parallele EN–DE Gespräche mit Rollenspiel & IPA',
    skillGrammar: 'Vergleichendes Grammatiklabor',
    skillGrammarDesc: 'Tabellen zu 4 Fällen, V2-Satzbau, Zeiten & KI-Quiz',
    skillFlashcards: 'SM-2 Karteikarten',
    skillFlashcardsDesc: 'Intelligente Wiederholung & Schnell-Quiz',
    skillSpeak: 'Aussprache & KI-Tutor',
    skillSpeakDesc: 'Wortgenaue Sprachbewertung & interaktiver Chat',
    roadmapTitle: 'CEFR-Lernpfad (A1 → B2)',
    roadmapSubtitle: 'Absolvieren Sie jede Einheit mit Audio-Vokabeln, Grammatikfokus und kurzem Verständnischeck.',
    completedLabel: 'Abgeschlossen',
    xpLabel: 'Lern-XP',
    allLevels: 'Alle Stufen',
    unitPrefix: 'Einheit',
    minutesShort: 'Min.',
    nextUp: 'Als Nächstes empfohlen',
    doneBadge: 'Erledigt',
    keyVocabTitle: 'Kernvokabular & Wendungen',
    grammarSpotlightTitle: 'EN ↔ DE Grammatik-Fokus',
    quickCheckTitle: 'Kurztest zum Abschließen',
    correctToast: 'Perfekt! Einheit abgeschlossen und XP gutgeschrieben.',
    wrongToast: 'Noch nicht ganz — prüfen Sie den Grammatik-Fokus und versuchen Sie es erneut.',
    tryAgain: 'Nochmal versuchen',
    nextLesson: 'Zur nächsten Einheit',
    practiceLinksTitle: 'Diese Einheit direkt weiterüben',
    openDialogue: 'Passenden Dialog öffnen',
    openGrammar: 'Vollständige Grammatik öffnen',
    openCards: 'Passende Karteikarten üben',
    unitsWord: 'Einheiten',
    cardsDue: 'fällig',
    dialoguesUnit: 'Dialoge',
    modulesUnit: 'Module',
    drillsUnit: 'Sprechübungen',
  },
};

export function CourseRoadmapStudio({
  lessons,
  progressRecords,
  explanationLang,
  dialogueCount,
  grammarModuleCount,
  flashcardCount,
  dueCardCount,
  onCompleteLesson,
  onNavigateTab,
  onOpenDialogue,
  onOpenGrammarModule,
  onOpenFlashcardCategory,
}: CourseRoadmapStudioProps) {
  const t = COPY[explanationLang];
  const stats = useMemo(
    () => computeCurriculumStats(lessons, progressRecords),
    [lessons, progressRecords],
  );
  const progressMap = useMemo(() => {
    const map = new Map<string, LessonProgressRecord>();
    for (const rec of progressRecords) {
      map.set(rec.lessonId, rec);
    }
    return map;
  }, [progressRecords]);

  const [levelFilter, setLevelFilter] = useState<'ALL' | 'A1' | 'A2' | 'B1' | 'B2'>('ALL');
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    () => stats.nextRecommendedLessonId || lessons[0]?.id || '',
  );
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [audioBusyKey, setAudioBusyKey] = useState<string | null>(null);
  const [audioError, setAudioError] = useState('');

  const visibleLessons = useMemo(
    () => (levelFilter === 'ALL' ? lessons : lessons.filter((l) => l.cefrLevel === levelFilter)),
    [lessons, levelFilter],
  );

  const activeLesson =
    visibleLessons.find((l) => l.id === selectedLessonId) || visibleLessons[0] || lessons[0];

  const activeProgress = activeLesson ? progressMap.get(activeLesson.id) : undefined;
  const isCorrectChoice =
    activeLesson && selectedOption !== null && selectedOption === activeLesson.quickCheck.correctIndex;

  const handleSelectLesson = (lessonId: string) => {
    setSelectedLessonId(lessonId);
    setSelectedOption(null);
    setAudioError('');
  };

  const handleAnswerQuickCheck = (optionIdx: number) => {
    if (!activeLesson || selectedOption !== null) return;
    setSelectedOption(optionIdx);
    if (optionIdx === activeLesson.quickCheck.correctIndex) {
      onCompleteLesson(activeLesson.id, 100);
    }
  };

  const handleSpeakVocab = async (key: string, text: string, lang: PracticeLang) => {
    setAudioBusyKey(key);
    setAudioError('');
    try {
      await playNativeSpeech(text, lang, false);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to play audio.');
    } finally {
      setAudioBusyKey(null);
    }
  };

  const handleGoNextLesson = () => {
    if (!activeLesson) return;
    const idx = lessons.findIndex((l) => l.id === activeLesson.id);
    const next = lessons[idx + 1];
    if (next) {
      setLevelFilter('ALL');
      handleSelectLesson(next.id);
    }
  };

  return (
    <section aria-label={t.roadmapTitle} className="space-y-8">
      {/* 4-Skill Interactive Launchpad */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-[#111827] dark:text-[#F8FAFC]">{t.launchpadTitle}</h2>
            <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1]">{t.launchpadSubtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('dialogues')}
            className="text-left bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] hover:border-[#0F172A] dark:hover:border-[#60A5FA] rounded-xl p-5 space-y-3 transition-colors group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA]"
          >
            <div className="flex items-center justify-between">
              <MessageSquare className="w-5 h-5 text-[#B45309] dark:text-[#FBBF24]" aria-hidden="true" />
              <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {dialogueCount} {t.dialoguesUnit}
              </span>
            </div>
            <div className="space-y-1">
              <p className="font-display text-base font-semibold text-[#111827] dark:text-[#F8FAFC] group-hover:text-[#1D4ED8] dark:group-hover:text-[#60A5FA] transition-colors">
                {t.skillDialogues}
              </p>
              <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">{t.skillDialoguesDesc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('grammar')}
            className="text-left bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] hover:border-[#0F172A] dark:hover:border-[#60A5FA] rounded-xl p-5 space-y-3 transition-colors group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA]"
          >
            <div className="flex items-center justify-between">
              <BookOpen className="w-5 h-5 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
              <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {grammarModuleCount} {t.modulesUnit}
              </span>
            </div>
            <div className="space-y-1">
              <p className="font-display text-base font-semibold text-[#111827] dark:text-[#F8FAFC] group-hover:text-[#1D4ED8] dark:group-hover:text-[#60A5FA] transition-colors">
                {t.skillGrammar}
              </p>
              <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">{t.skillGrammarDesc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('flashcards')}
            className="text-left bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] hover:border-[#0F172A] dark:hover:border-[#60A5FA] rounded-xl p-5 space-y-3 transition-colors group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA]"
          >
            <div className="flex items-center justify-between">
              <Layers className="w-5 h-5 text-[#047857] dark:text-[#34D399]" aria-hidden="true" />
              <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {flashcardCount} · {dueCardCount} {t.cardsDue}
              </span>
            </div>
            <div className="space-y-1">
              <p className="font-display text-base font-semibold text-[#111827] dark:text-[#F8FAFC] group-hover:text-[#1D4ED8] dark:group-hover:text-[#60A5FA] transition-colors">
                {t.skillFlashcards}
              </p>
              <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">{t.skillFlashcardsDesc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('speak')}
            className="text-left bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] hover:border-[#0F172A] dark:hover:border-[#60A5FA] rounded-xl p-5 space-y-3 transition-colors group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA]"
          >
            <div className="flex items-center justify-between">
              <Mic className="w-5 h-5 text-[#0F172A] dark:text-[#E2E8F0]" aria-hidden="true" />
              <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                6 {t.drillsUnit}
              </span>
            </div>
            <div className="space-y-1">
              <p className="font-display text-base font-semibold text-[#111827] dark:text-[#F8FAFC] group-hover:text-[#1D4ED8] dark:group-hover:text-[#60A5FA] transition-colors">
                {t.skillSpeak}
              </p>
              <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">{t.skillSpeakDesc}</p>
            </div>
          </button>
        </div>
      </div>

      {/* CEFR Curriculum Header & Progress Overview */}
      <div className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-[#111827] dark:text-[#F8FAFC]">{t.roadmapTitle}</h2>
            <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1]">{t.roadmapSubtitle}</p>
          </div>

          <div className="flex items-center gap-6 shrink-0">
            <div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t.completedLabel}</p>
              <p className="font-display text-2xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums">
                {stats.completedCount} / {stats.totalLessons}
              </p>
            </div>
            <div className="h-9 w-px bg-[#E2E7EE] dark:bg-[#1E293B]" aria-hidden="true" />
            <div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t.xpLabel}</p>
              <p
                data-testid="curriculum-xp"
                className="font-display text-2xl font-bold text-[#1D4ED8] dark:text-[#60A5FA] tabular-nums"
              >
                {stats.totalXp} XP
              </p>
            </div>
          </div>
        </div>

        {/* Clean Progress Bar */}
        <div className="space-y-2">
          <div className="h-2 w-full bg-[#EFF2F7] dark:bg-[#1E293B] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1D4ED8] dark:bg-[#3B82F6] transition-all duration-300"
              style={{ width: `${Math.max(4, stats.completionPercent)}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filter curriculum by CEFR level"
              className="inline-flex items-center p-1 bg-[#EFF2F7] dark:bg-[#1E293B] rounded-lg"
            >
              {LEVELS.map((lvl) => {
                const countInfo = lvl === 'ALL' ? null : stats.byLevel[lvl];
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                      levelFilter === lvl
                        ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                        : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    {lvl === 'ALL'
                      ? t.allLevels
                      : `${lvl} (${countInfo?.completed}/${countInfo?.total})`}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              {stats.completionPercent}%
            </span>
          </div>
        </div>
      </div>

      {/* Two-Column Curriculum Workspace: Unit List + Active Lesson Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Ordered Unit Selector */}
        <div className="lg:col-span-5 space-y-3" aria-label="Course Units">
          {visibleLessons.map((lesson) => {
            const isSelected = lesson.id === activeLesson?.id;
            const completed = progressMap.get(lesson.id);
            const isRecommended = lesson.id === stats.nextRecommendedLessonId;

            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => handleSelectLesson(lesson.id)}
                aria-pressed={isSelected}
                className={`w-full text-left rounded-xl border p-4 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA] ${
                  isSelected
                    ? 'bg-white dark:bg-[#111827] border-[#0F172A] dark:border-[#60A5FA] ring-1 ring-[#0F172A] dark:ring-[#60A5FA]'
                    : 'bg-white dark:bg-[#111827] border-[#E2E7EE] dark:border-[#1F2937] hover:border-[#94A3B8] dark:hover:border-[#475569]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      <span className="font-mono font-semibold text-[#111827] dark:text-[#F8FAFC]">
                        {lesson.cefrLevel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {t.unitPrefix} 0{lesson.unitNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {lesson.estimatedMinutes} {t.minutesShort}
                      </span>
                    </div>
                    <h3 className="font-display text-[15px] font-semibold text-[#111827] dark:text-[#F8FAFC] leading-snug">
                      {lesson.title[explanationLang]}
                    </h3>
                    <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] line-clamp-2">
                      {lesson.subtitle[explanationLang]}
                    </p>
                  </div>

                  <div className="shrink-0 pt-0.5">
                    {completed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#047857] dark:text-[#34D399]">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span className="sr-only">{t.doneBadge}</span>
                      </span>
                    ) : isRecommended ? (
                      <span className="font-mono text-[11px] font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                        {t.nextUp}
                      </span>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Active Lesson Interactive Detail */}
        {activeLesson && (
          <article className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-2xl p-6 sm:p-7 space-y-6">
            <div className="space-y-2 pb-5 border-b border-[#EEF1F5] dark:border-[#1E293B]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                    {activeLesson.cefrLevel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {t.unitPrefix} 0{activeLesson.unitNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {activeLesson.estimatedMinutes} {t.minutesShort}
                  </span>
                </div>
                {activeProgress && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857] dark:text-[#34D399]">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    {t.doneBadge} · {activeProgress.bestScore}%
                  </span>
                )}
              </div>
              <h3 className="font-display text-2xl font-bold text-[#111827] dark:text-[#F8FAFC]">
                {activeLesson.title[explanationLang]}
              </h3>
              <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">
                {activeLesson.subtitle[explanationLang]}
              </p>
            </div>

            {audioError && (
              <p
                role="alert"
                className="text-xs text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg px-3 py-2"
              >
                {audioError}
              </p>
            )}

            {/* Key Bilingual Vocabulary Preview */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                {t.keyVocabTitle}
              </h4>
              <div className="divide-y divide-[#EEF1F5] dark:divide-[#1E293B] border border-[#E2E7EE] dark:border-[#1E293B] rounded-xl overflow-hidden">
                {activeLesson.keyVocab.map((item, idx) => (
                  <div
                    key={idx}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FAFBFD] dark:bg-[#0F172A]"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                        <span className="font-mono text-xs text-[#B45309] dark:text-[#FBBF24] mr-2">DE</span>
                        {item.de}
                      </p>
                      <p className="text-sm text-[#374151] dark:text-[#CBD5E1]">
                        <span className="font-mono text-xs text-[#1D4ED8] dark:text-[#60A5FA] mr-2">EN</span>
                        {item.en}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{item.note}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSpeakVocab(`v-de-${activeLesson.id}-${idx}`, item.de, 'de')}
                        disabled={audioBusyKey === `v-de-${activeLesson.id}-${idx}`}
                        aria-label={`Listen to German: ${item.de}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B45309] dark:text-[#FBBF24] bg-[#FFFBEB] dark:bg-[#451A03]/50 hover:bg-[#FEF3C7] dark:hover:bg-[#78350F]/60 rounded-md transition-colors"
                      >
                        {audioBusyKey === `v-de-${activeLesson.id}-${idx}` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        DE
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSpeakVocab(`v-en-${activeLesson.id}-${idx}`, item.en, 'en')}
                        disabled={audioBusyKey === `v-en-${activeLesson.id}-${idx}`}
                        aria-label={`Listen to English: ${item.en}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/60 rounded-md transition-colors"
                      >
                        {audioBusyKey === `v-en-${activeLesson.id}-${idx}` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        EN
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Comparative Grammar Spotlight */}
            <div className="bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#1E293B] rounded-xl p-4 sm:p-5 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                {t.grammarSpotlightTitle}
              </h4>
              <p className="text-sm text-[#1F2937] dark:text-[#E2E8F0] leading-relaxed">
                {activeLesson.grammarSpotlight[explanationLang]}
              </p>
            </div>

            {/* Inline Quick Mastery Check */}
            <div className="border border-[#E2E7EE] dark:border-[#1E293B] rounded-xl p-5 space-y-4">
              <div className="space-y-1">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
                  {t.quickCheckTitle}
                </h4>
                <p className="text-[15px] font-semibold text-[#111827] dark:text-[#F8FAFC] leading-snug">
                  {activeLesson.quickCheck.question[explanationLang]}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {activeLesson.quickCheck.options.map((opt, idx) => {
                  const isChosen = selectedOption === idx;
                  const isAnswer = idx === activeLesson.quickCheck.correctIndex;
                  let btnStyle =
                    'bg-white dark:bg-[#0F172A] border-[#E2E7EE] dark:border-[#334155] text-[#111827] dark:text-[#F1F5F9] hover:border-[#0F172A] dark:hover:border-[#60A5FA] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]';

                  if (selectedOption !== null) {
                    if (isAnswer) {
                      btnStyle =
                        'bg-[#ECFDF5] dark:bg-[#064E3B]/40 border-[#059669] dark:border-[#10B981] text-[#065F46] dark:text-[#A7F3D0] font-semibold';
                    } else if (isChosen && !isAnswer) {
                      btnStyle =
                        'bg-[#FEF2F2] dark:bg-[#450A0A]/45 border-[#DC2626] dark:border-[#EF4444] text-[#991B1B] dark:text-[#FCA5A5]';
                    } else {
                      btnStyle =
                        'bg-[#F8FAFC] dark:bg-[#0F172A]/50 border-[#EEF1F5] dark:border-[#1E293B] text-[#64748B] dark:text-[#64748B]';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleAnswerQuickCheck(idx)}
                      disabled={selectedOption !== null}
                      className={`w-full text-left px-4 py-3 text-sm border rounded-lg transition-colors flex items-center gap-3 ${btnStyle}`}
                    >
                      <span className="font-mono text-xs font-semibold opacity-70">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {selectedOption !== null && (
                <div
                  className={`rounded-lg p-4 space-y-3 text-sm ${
                    isCorrectChoice
                      ? 'bg-[#ECFDF5] dark:bg-[#064E3B]/35 border border-[#A7F3D0] dark:border-[#065F46] text-[#065F46] dark:text-[#A7F3D0]'
                      : 'bg-[#FFFBEB] dark:bg-[#451A03]/45 border border-[#FDE68A] dark:border-[#92400E] text-[#92400E] dark:text-[#FDE68A]'
                  }`}
                >
                  <p className="font-semibold">
                    {isCorrectChoice ? t.correctToast : t.wrongToast}
                  </p>
                  <p className="leading-relaxed">
                    {activeLesson.quickCheck.explanation[explanationLang]}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {!isCorrectChoice ? (
                      <button
                        type="button"
                        onClick={() => setSelectedOption(null)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#111827] dark:text-[#F1F5F9] bg-white dark:bg-[#1E293B] border border-[#E2E7EE] dark:border-[#334155] hover:border-[#0F172A] dark:hover:border-[#60A5FA] rounded-lg"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        {t.tryAgain}
                      </button>
                    ) : (
                      activeLesson.unitNumber < lessons.length && (
                        <button
                          type="button"
                          onClick={handleGoNextLesson}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] rounded-lg"
                        >
                          {t.nextLesson}
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Deep Studio Links for this Lesson */}
            <div className="pt-2 border-t border-[#EEF1F5] dark:border-[#1E293B] space-y-3">
              <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">{t.practiceLinksTitle}</p>
              <div className="flex flex-wrap items-center gap-2.5">
                {activeLesson.linkedDialogueId && (
                  <button
                    type="button"
                    onClick={() => onOpenDialogue(activeLesson.linkedDialogueId!)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#B45309] dark:text-[#FBBF24]" aria-hidden="true" />
                    {t.openDialogue}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenGrammarModule(activeLesson.linkedGrammarModuleId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
                  {t.openGrammar}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFlashcardCategory(activeLesson.linkedFlashcardCategory)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg transition-colors"
                >
                  <Layers className="w-3.5 h-3.5 text-[#047857] dark:text-[#34D399]" aria-hidden="true" />
                  {t.openCards} ({activeLesson.linkedFlashcardCategory})
                </button>
              </div>
            </div>
          </article>
        )}
      </div>
    </section>
  );
}
