import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, Mic, Moon, Sparkles, Sun } from 'lucide-react';
import type {
  BilingualDialogue,
  ChatTurn,
  DialogueLine,
  ExplanationLang,
  FlashcardItem,
  GermanGender,
  LessonProgressRecord,
  PracticeLang,
  PronunciationHistoryItem,
  ReviewRating,
  SpeakSubTab,
  StudioTab,
  TutorPersona,
} from './types';
import { EDITORIAL_IMAGES, SEED_DIALOGUES, SEED_FLASHCARDS } from './data/seedData';
import { COURSE_LESSONS, GRAMMAR_MODULES } from './data/curriculumData';
import {
  calculateNextReview,
  computeDeckStats,
  createFlashcardRecord,
} from './utils/srs';
import { upsertLessonCompletion } from './utils/grammarQuiz';
import {
  createUserFlashcard,
  deleteUserFlashcard,
  ensureUserProfile,
  fetchUserChatMessages,
  fetchUserFlashcards,
  fetchUserPronunciationLogs,
  saveUserChatMessage,
  saveUserPronunciationLog,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
  updateExplanationLangPref,
  updateUserFlashcardSrs,
} from './services/firebase';
import { Header } from './components/Header';
import { CourseRoadmapStudio } from './components/CourseRoadmapStudio';
import { DialogueStudio } from './components/DialogueStudio';
import { GrammarLabStudio } from './components/GrammarLabStudio';
import { FlashcardStudio } from './components/FlashcardStudio';
import { PronunciationStudio } from './components/PronunciationStudio';
import { AiTutorStudio } from './components/AiTutorStudio';
import { StudyStatsWidget } from './components/StudyStatsWidget';
import {
  applyStudyActivity,
  createSeedStudyLogs,
  toLocalDateKey,
  type DailyStudyLog,
  type StudyActivityType,
} from './utils/studyStats';
import {
  fetchCloudLessonProgress,
  fetchCloudStudyStats,
  logCloudStudyActivity,
  saveCloudLessonProgress,
  updateCloudDailyGoal,
} from './services/studyStatsApi';
import {
  applyThemeToDocument,
  readBrowserInitialTheme,
  THEME_STORAGE_KEY,
  type ThemeMode,
} from './utils/theme';

const LS_KEYS = {
  cards: 'bb_flashcards_v1',
  history: 'bb_pronunciation_v1',
  dialogues: 'bb_custom_dialogues_v1',
  chat: 'bb_chat_v1',
  lang: 'bb_explain_lang_v1',
  studyLogs: 'bb_study_logs_v1',
  dailyGoal: 'bb_daily_goal_v1',
  lessonProgress: 'bb_lesson_progress_v1',
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function hydrateFlashcards(): FlashcardItem[] {
  const saved = readLocal<FlashcardItem[] | null>(LS_KEYS.cards, null);
  if (!saved || saved.length === 0) return SEED_FLASHCARDS;
  // Preserve existing user review history while appending any newly added seed cards
  const existingIds = new Set(saved.map((c) => c.id));
  const missingSeeds = SEED_FLASHCARDS.filter((s) => !existingIds.has(s.id));
  return missingSeeds.length > 0 ? [...saved, ...missingSeeds] : saved;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('courses');
  const [speakSubTab, setSpeakSubTab] = useState<SpeakSubTab>('pronunciation');
  const [explanationLang, setExplanationLang] = useState<ExplanationLang>(() =>
    readLocal<ExplanationLang>(LS_KEYS.lang, 'vi'),
  );
  const [theme, setTheme] = useState<ThemeMode>(readBrowserInitialTheme);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [customDialogues, setCustomDialogues] = useState<BilingualDialogue[]>(() =>
    readLocal<BilingualDialogue[]>(LS_KEYS.dialogues, []),
  );
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>(hydrateFlashcards);
  const [pronHistory, setPronHistory] = useState<PronunciationHistoryItem[]>(() =>
    readLocal<PronunciationHistoryItem[]>(LS_KEYS.history, []),
  );
  const [turnsByPersona, setTurnsByPersona] = useState<Record<TutorPersona, ChatTurn[]>>(() =>
    readLocal<Record<TutorPersona, ChatTurn[]>>(LS_KEYS.chat, {
      'grammar-coach': [],
      'berlin-cafe': [],
      'london-colleague': [],
    }),
  );
  const [lessonProgress, setLessonProgress] = useState<LessonProgressRecord[]>(() =>
    readLocal<LessonProgressRecord[]>(LS_KEYS.lessonProgress, []),
  );

  const [targetDialogueId, setTargetDialogueId] = useState<string | null>(null);
  const [targetGrammarModuleId, setTargetGrammarModuleId] = useState<string | null>(null);
  const [targetFlashcardCategory, setTargetFlashcardCategory] = useState<string | null>(null);
  const [pronPrompt, setPronPrompt] = useState<{
    text: string;
    language: PracticeLang;
  } | null>(null);

  const [studyLogs, setStudyLogs] = useState<DailyStudyLog[]>(() =>
    readLocal<DailyStudyLog[]>(LS_KEYS.studyLogs, createSeedStudyLogs()),
  );
  const [dailyGoal, setDailyGoal] = useState<number>(() =>
    readLocal<number>(LS_KEYS.dailyGoal, 15),
  );
  const [statsError, setStatsError] = useState('');

  const allDialogues = useMemo(
    () => [...customDialogues, ...SEED_DIALOGUES],
    [customDialogues],
  );

  const deckStats = useMemo(() => computeDeckStats(flashcards), [flashcards]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_KEYS.lang, JSON.stringify(explanationLang));
      window.localStorage.setItem(LS_KEYS.cards, JSON.stringify(flashcards));
      window.localStorage.setItem(LS_KEYS.history, JSON.stringify(pronHistory));
      window.localStorage.setItem(LS_KEYS.dialogues, JSON.stringify(customDialogues));
      window.localStorage.setItem(LS_KEYS.chat, JSON.stringify(turnsByPersona));
      window.localStorage.setItem(LS_KEYS.studyLogs, JSON.stringify(studyLogs));
      window.localStorage.setItem(LS_KEYS.dailyGoal, JSON.stringify(dailyGoal));
      window.localStorage.setItem(LS_KEYS.lessonProgress, JSON.stringify(lessonProgress));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    explanationLang,
    flashcards,
    pronHistory,
    customDialogues,
    turnsByPersona,
    studyLogs,
    dailyGoal,
    lessonProgress,
  ]);

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    const unsubscribe = subscribeAuth(async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) return;

      try {
        await ensureUserProfile(nextUser, explanationLang);
        const [
          cloudCards,
          cloudLogs,
          coachChat,
          cafeChat,
          londonChat,
          sqlStats,
          sqlLessons,
        ] = await Promise.all([
          fetchUserFlashcards(nextUser.uid),
          fetchUserPronunciationLogs(nextUser.uid),
          fetchUserChatMessages(nextUser.uid, 'grammar-coach'),
          fetchUserChatMessages(nextUser.uid, 'berlin-cafe'),
          fetchUserChatMessages(nextUser.uid, 'london-colleague'),
          fetchCloudStudyStats().catch(() => null),
          fetchCloudLessonProgress().catch(() => null),
        ]);

        if (cloudCards.length > 0) {
          setFlashcards(cloudCards);
        }
        if (cloudLogs.length > 0) {
          setPronHistory(cloudLogs);
        }
        if (coachChat.length + cafeChat.length + londonChat.length > 0) {
          setTurnsByPersona({
            'grammar-coach': coachChat,
            'berlin-cafe': cafeChat,
            'london-colleague': londonChat,
          });
        }
        if (sqlStats) {
          setDailyGoal(sqlStats.dailyGoal);
          if (sqlStats.logs.length > 0) {
            setStudyLogs(sqlStats.logs);
          }
        }
        if (sqlLessons && sqlLessons.length > 0) {
          setLessonProgress(sqlLessons);
        }
      } catch (err) {
        console.error('Failed to sync cloud progress:', err);
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or blocked.',
      );
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    try {
      await signOutUser();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign out.');
    }
  };

  const handleChangeExplanationLang = (lang: ExplanationLang) => {
    setExplanationLang(lang);
    if (user) {
      void updateExplanationLangPref(user.uid, lang).catch(() => {});
    }
  };

  const recordStudyActivity = (activityType: StudyActivityType, minutesDelta = 2) => {
    const todayKey = toLocalDateKey();
    setStatsError('');
    setStudyLogs((prev) => applyStudyActivity(prev, todayKey, activityType, minutesDelta));
    if (user) {
      void logCloudStudyActivity({
        studyDate: todayKey,
        activityType,
        minutesDelta,
      })
        .then((snapshot) => {
          setDailyGoal(snapshot.dailyGoal);
          if (snapshot.logs.length > 0) setStudyLogs(snapshot.logs);
        })
        .catch((err) => {
          setStatsError(
            err instanceof Error ? err.message : 'Unable to sync study streak right now.',
          );
        });
    }
  };

  const handleChangeDailyGoal = (nextGoal: number) => {
    const safeGoal = Math.max(5, Math.min(100, Math.round(nextGoal)));
    setStatsError('');
    setDailyGoal(safeGoal);
    if (user) {
      void updateCloudDailyGoal(safeGoal)
        .then((snapshot) => {
          setDailyGoal(snapshot.dailyGoal);
        })
        .catch((err) => {
          setStatsError(
            err instanceof Error ? err.message : 'Unable to save daily goal right now.',
          );
        });
    }
  };

  const handleCompleteLesson = (lessonId: string, score: number) => {
    setLessonProgress((prev) => upsertLessonCompletion(prev, lessonId, score, Date.now()));
    recordStudyActivity('dialogue', 5);
    if (user) {
      void saveCloudLessonProgress(lessonId, score)
        .then((synced) => {
          if (synced.length > 0) setLessonProgress(synced);
        })
        .catch(() => {});
    }
  };

  const handleGradeCard = (cardId: string, rating: ReviewRating) => {
    const target = flashcards.find((c) => c.id === cardId);
    if (!target) return;
    const updatedSrs = calculateNextReview(target, rating, Date.now());
    const nextCard: FlashcardItem = { ...target, ...updatedSrs };

    setFlashcards((prev) => prev.map((c) => (c.id === cardId ? nextCard : c)));
    recordStudyActivity('flashcard', 1);
    if (user) {
      void updateUserFlashcardSrs(user.uid, cardId, updatedSrs).catch(() => {
        void createUserFlashcard(user.uid, nextCard).catch(() => {});
      });
    }
  };

  const handleAddCard = (input: {
    german: string;
    english: string;
    ipaDe: string;
    ipaEn: string;
    gender: GermanGender;
    partOfSpeech: string;
    category: string;
    exampleDe: string;
    exampleEn: string;
    grammarNote: string;
  }) => {
    const newCard = createFlashcardRecord(input, Date.now());
    setFlashcards((prev) => [newCard, ...prev]);
    recordStudyActivity('flashcard', 1);
    if (user) {
      void createUserFlashcard(user.uid, newCard).catch(() => {});
    }
  };

  const handleDeleteCard = (cardId: string) => {
    setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
    if (user) {
      void deleteUserFlashcard(user.uid, cardId).catch(() => {});
    }
  };

  const handleSaveLineAsFlashcard = (line: DialogueLine, scenario: string) => {
    const exists = flashcards.some(
      (c) => c.german.toLowerCase() === line.german.toLowerCase(),
    );
    if (exists) return;

    const card = createFlashcardRecord(
      {
        german: line.german,
        english: line.english,
        ipaDe: line.ipaDe,
        ipaEn: line.ipaEn,
        gender: 'none',
        partOfSpeech: 'Dialogue Line',
        category: scenario,
        exampleDe: line.german,
        exampleEn: line.english,
        grammarNote: line.quickGrammarNote[explanationLang],
      },
      Date.now(),
    );
    setFlashcards((prev) => [card, ...prev]);
    recordStudyActivity('dialogue', 2);
    if (user) {
      void createUserFlashcard(user.uid, card).catch(() => {});
    }
  };

  const handleSelectTab = (tab: StudioTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handlePracticeLinePronunciation = (text: string, language: PracticeLang) => {
    setPronPrompt({ text, language });
    setSpeakSubTab('pronunciation');
    setActiveTab('speak');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDialogueFromLesson = (dialogueId: string) => {
    setTargetDialogueId(dialogueId);
    setActiveTab('dialogues');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenGrammarFromLesson = (moduleId: string) => {
    setTargetGrammarModuleId(moduleId);
    setActiveTab('grammar');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenFlashcardsFromLesson = (category: string) => {
    setTargetFlashcardCategory(category);
    setActiveTab('flashcards');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRecordPronunciation = (item: PronunciationHistoryItem) => {
    setPronHistory((prev) => [item, ...prev].slice(0, 30));
    recordStudyActivity('pronunciation', 3);
    if (user) {
      void saveUserPronunciationLog(user.uid, item).catch(() => {});
    }
  };

  const handleAppendChatTurns = (persona: TutorPersona, newTurns: ChatTurn[]) => {
    setTurnsByPersona((prev) => ({
      ...prev,
      [persona]: [...(prev[persona] || []), ...newTurns],
    }));
    recordStudyActivity('tutor', 2);
    if (user) {
      for (const turn of newTurns) {
        void saveUserChatMessage(user.uid, turn).catch(() => {});
      }
    }
  };

  const handleClearChat = (persona: TutorPersona) => {
    setTurnsByPersona((prev) => ({
      ...prev,
      [persona]: [],
    }));
  };

  const copy = {
    vi: {
      kicker: 'Nền tảng Học Song Ngữ Anh – Đức chuẩn CEFR',
      title: 'Học tiếng Anh & tiếng Đức bài bản từ A1 đến B2.',
      subtitle:
        'Lộ trình 8 bài học có kiểm tra nhanh, bảng ngữ pháp đối chiếu 4 Cách & V2, hội thoại đóng vai đời thực, 20+ Flashcard SM-2 và gia sư chấm phát âm AI.',
      cta: 'Vào Phòng Ngữ pháp Đối chiếu',
      secondaryCta: 'Luyện phát âm AI',
      unitsLabel: 'bài CEFR',
      dialoguesLabel: 'hội thoại',
      cardsDueLabel: 'thẻ cần ôn',
      explainLangLabel: 'Ngôn ngữ giải thích',
      themeLabel: 'Giao diện',
      themeLight: 'Sáng',
      themeDark: 'Tối',
      syncedNote: 'Đã đồng bộ đám mây',
      guestNote: 'Chế độ khách (lưu trên trình duyệt) · Đăng nhập để đồng bộ tiến độ',
      speakHeading: 'Phòng Luyện Nói & Gia sư Song ngữ AI',
      speakSub: 'Chấm điểm phát âm từng âm vị bằng giọng thật hoặc trò chuyện đối chiếu cùng gia sư AI.',
      subPronunciation: 'Chấm phát âm AI',
      subTutor: 'Gia sư Hội thoại AI',
    },
    en: {
      kicker: 'CEFR English · Deutsch Bilingual Learning Platform',
      title: 'Master English & Deutsch side by side from A1 to B2.',
      subtitle:
        'Follow a structured 8-unit CEFR roadmap with comparative grammar tables, roleplay dialogues, 20+ SM-2 flashcards, quick quizzes, and real-voice AI coaching.',
      cta: 'Open Grammar Lab',
      secondaryCta: 'Voice Coach',
      unitsLabel: 'CEFR units',
      dialoguesLabel: 'dialogues',
      cardsDueLabel: 'cards due',
      explainLangLabel: 'Explanation language',
      themeLabel: 'Theme',
      themeLight: 'Light',
      themeDark: 'Dark',
      syncedNote: 'Synced to cloud',
      guestNote: 'Guest mode (saved locally) · Sign in to sync progress across devices',
      speakHeading: 'Speaking Studio & Bilingual AI Tutor',
      speakSub: 'Score your live English & German pronunciation word-by-word or practice free conversation.',
      subPronunciation: 'AI Pronunciation Coach',
      subTutor: 'Bilingual AI Tutor',
    },
    de: {
      kicker: 'Zweisprachige CEFR-Lernplattform Englisch & Deutsch',
      title: 'Englisch & Deutsch strukturiert von A1 bis B2 meistern.',
      subtitle:
        '8 CEFR-Lerneinheiten mit Kurztests, vergleichenden Grammatiktabellen, Rollenspiel-Dialogen, SM-2-Karteikarten und KI-Aussprachebewertung.',
      cta: 'Zum Grammatiklabor',
      secondaryCta: 'Aussprache-Coach',
      unitsLabel: 'CEFR-Einheiten',
      dialoguesLabel: 'Dialoge',
      cardsDueLabel: 'fällige Karten',
      explainLangLabel: 'Erklärungssprache',
      themeLabel: 'Design',
      themeLight: 'Hell',
      themeDark: 'Dunkel',
      syncedNote: 'In der Cloud synchronisiert',
      guestNote: 'Gastmodus (lokal gespeichert) · Anmelden für Cloud-Sync',
      speakHeading: 'Aussprache-Studio & Zweisprachiger KI-Tutor',
      speakSub: 'Wortgenaue KI-Aussprachebewertung oder freies Gespräch mit dem bilingualen Tutor.',
      subPronunciation: 'KI-Aussprache-Coach',
      subTutor: 'Bilingualer KI-Tutor',
    },
  }[explanationLang];

  return (
    <div
      id="studio-top"
      className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B1120] text-[#111827] dark:text-[#F1F5F9] flex flex-col transition-colors duration-200"
    >
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        explanationLang={explanationLang}
        user={user}
        authLoading={!authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-8">
        {authError && (
          <div
            role="alert"
            className="bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5] rounded-lg px-4 py-3 text-sm"
          >
            {authError}
          </div>
        )}

        {activeTab === 'courses' && (
          <section
            aria-label="Studio introduction"
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch"
          >
            <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-2xl p-6 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  <span className="font-mono text-[#1D4ED8] dark:text-[#60A5FA] font-semibold">EN</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#94A3B8] dark:text-[#64748B]">↔</span>
                  <span className="font-mono text-[#B45309] dark:text-[#FBBF24] font-semibold">DE</span>
                  <span aria-hidden="true" className="mx-2 text-[#CBD5E1] dark:text-[#334155]">·</span>
                  <span>{copy.kicker}</span>
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#111827] dark:text-[#F8FAFC] leading-[1.12] text-balance">
                  {copy.title}
                </h1>
                <p className="text-[15px] sm:text-base text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed max-w-[60ch]">
                  {copy.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EEF1F5] dark:border-[#1E293B]">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectTab('grammar')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap"
                  >
                    {copy.cta}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSpeakSubTab('pronunciation');
                      handleSelectTab('speak');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Mic className="w-4 h-4" aria-hidden="true" />
                    {copy.secondaryCta}
                  </button>
                </div>

                <div className="flex items-center gap-3.5 text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                  <span>
                    <strong className="text-[#111827] dark:text-[#F8FAFC]">{COURSE_LESSONS.length}</strong> {copy.unitsLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-[#111827] dark:text-[#F8FAFC]">{allDialogues.length}</strong> {copy.dialoguesLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-[#111827] dark:text-[#F8FAFC]">{deckStats.dueNow}</strong> {copy.cardsDueLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#E2E7EE] dark:border-[#1F2937] bg-[#EFF2F7] dark:bg-[#111827] min-h-[240px]">
              {!heroImgFailed ? (
                <img
                  src={EDITORIAL_IMAGES.hero}
                  alt="Sunlit European bilingual study desk overlooking classic brick and modern glass architecture"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover dark:brightness-90 dark:contrast-105"
                />
              ) : (
                <div className="w-full h-full flex flex-col justify-between p-8 bg-gradient-to-br from-[#EFF6FF] via-[#F7F8FA] to-[#FFFBEB] dark:from-[#0F172A] dark:via-[#111827] dark:to-[#1E293B]">
                  <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8]">EN ↔ DE</span>
                  <div>
                    <p className="font-display text-2xl font-bold text-[#111827] dark:text-[#F8FAFC]">Brücke &amp; Bridge</p>
                    <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1] mt-1">Berlin · Munich · London · Oxford</p>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E7EE] dark:border-[#1F2937]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{copy.explainLangLabel}</span>
              <div
                role="group"
                aria-label="Select grammar and coaching explanation language"
                className="inline-flex items-center p-1 bg-[#EFF2F7] dark:bg-[#1E293B] rounded-lg"
              >
                {(
                  [
                    { id: 'vi', label: 'Tiếng Việt' },
                    { id: 'en', label: 'English' },
                    { id: 'de', label: 'Deutsch' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeExplanationLang(opt.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      explanationLang === opt.id
                        ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                        : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{copy.themeLabel}</span>
              <div
                role="group"
                aria-label="Color theme mode"
                className="inline-flex items-center p-1 bg-[#EFF2F7] dark:bg-[#1E293B] rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  aria-pressed={theme === 'light'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    theme === 'light'
                      ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                      : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                  {copy.themeLight}
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  aria-pressed={theme === 'dark'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    theme === 'dark'
                      ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                      : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                  {copy.themeDark}
                </button>
              </div>
            </div>
          </div>

          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {user
              ? `${copy.syncedNote} · ${user.displayName || user.email}`
              : copy.guestNote}
          </p>
        </div>

        {activeTab === 'courses' && (
          <>
            <StudyStatsWidget
              logs={studyLogs}
              dailyGoal={dailyGoal}
              explanationLang={explanationLang}
              masteredCards={deckStats.masteredCount}
              totalCards={deckStats.total}
              dueCards={deckStats.dueNow}
              pronunciationScores={pronHistory.map((p) => p.overallScore)}
              statsError={statsError}
              onChangeDailyGoal={handleChangeDailyGoal}
              onQuickCheckIn={() => recordStudyActivity('dialogue', 2)}
            />
            <CourseRoadmapStudio
              lessons={COURSE_LESSONS}
              progressRecords={lessonProgress}
              explanationLang={explanationLang}
              dialogueCount={allDialogues.length}
              grammarModuleCount={GRAMMAR_MODULES.length}
              flashcardCount={flashcards.length}
              dueCardCount={deckStats.dueNow}
              onCompleteLesson={handleCompleteLesson}
              onNavigateTab={handleSelectTab}
              onOpenDialogue={handleOpenDialogueFromLesson}
              onOpenGrammarModule={handleOpenGrammarFromLesson}
              onOpenFlashcardCategory={handleOpenFlashcardsFromLesson}
            />
          </>
        )}

        {activeTab === 'dialogues' && (
          <DialogueStudio
            dialogues={allDialogues}
            explanationLang={explanationLang}
            initialDialogueId={targetDialogueId}
            onAddCustomDialogue={(d) => {
              setCustomDialogues((prev) => [d, ...prev]);
              recordStudyActivity('dialogue', 3);
            }}
            onSaveLineAsFlashcard={handleSaveLineAsFlashcard}
            onPracticeLinePronunciation={handlePracticeLinePronunciation}
          />
        )}

        {activeTab === 'grammar' && (
          <GrammarLabStudio
            modules={GRAMMAR_MODULES}
            explanationLang={explanationLang}
            initialModuleId={targetGrammarModuleId}
            onRecordPractice={() => recordStudyActivity('dialogue', 2)}
          />
        )}

        {activeTab === 'flashcards' && (
          <FlashcardStudio
            cards={flashcards}
            explanationLang={explanationLang}
            initialCategory={targetFlashcardCategory}
            onGradeCard={handleGradeCard}
            onAddCard={handleAddCard}
            onDeleteCard={handleDeleteCard}
          />
        )}

        {activeTab === 'speak' && (
          <section aria-label={copy.speakHeading} className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] dark:text-[#F8FAFC]">
                  {copy.speakHeading}
                </h2>
                <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1] mt-0.5">{copy.speakSub}</p>
              </div>
              <div
                role="tablist"
                aria-label="Speaking and AI tools"
                className="inline-flex items-center p-1 bg-[#EFF2F7] dark:bg-[#1E293B] rounded-lg self-start"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={speakSubTab === 'pronunciation'}
                  onClick={() => setSpeakSubTab('pronunciation')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    speakSubTab === 'pronunciation'
                      ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                      : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  {copy.subPronunciation}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={speakSubTab === 'tutor'}
                  onClick={() => setSpeakSubTab('tutor')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    speakSubTab === 'tutor'
                      ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                      : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  {copy.subTutor}
                </button>
              </div>
            </div>

            {speakSubTab === 'pronunciation' ? (
              <PronunciationStudio
                explanationLang={explanationLang}
                initialPrompt={pronPrompt}
                history={pronHistory}
                onRecordHistory={handleRecordPronunciation}
              />
            ) : (
              <AiTutorStudio
                explanationLang={explanationLang}
                turnsByPersona={turnsByPersona}
                onAppendTurns={handleAppendChatTurns}
                onClearPersonaHistory={handleClearChat}
              />
            )}
          </section>
        )}
      </main>

      <footer className="border-t border-[#E2E7EE] dark:border-[#1F2937] bg-white dark:bg-[#0F172A] mt-16 transition-colors duration-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
          <span>Brücke &amp; Bridge · English &amp; Deutsch CEFR Learning Platform</span>
          <span>A1–B2 Curriculum · Comparative Grammar · SM-2 Flashcards · AI Voice &amp; Tutor</span>
        </div>
      </footer>
    </div>
  );
}
