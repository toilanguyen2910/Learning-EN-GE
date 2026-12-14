import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight } from 'lucide-react';
import type {
  BilingualDialogue,
  ChatTurn,
  DialogueLine,
  ExplanationLang,
  FlashcardItem,
  GermanGender,
  PracticeLang,
  PronunciationHistoryItem,
  ReviewRating,
  StudioTab,
  TutorPersona,
} from './types';
import { EDITORIAL_IMAGES, SEED_DIALOGUES, SEED_FLASHCARDS } from './data/seedData';
import {
  calculateNextReview,
  computeDeckStats,
  createFlashcardRecord,
} from './utils/srs';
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
import { DialogueStudio } from './components/DialogueStudio';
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
  fetchCloudStudyStats,
  logCloudStudyActivity,
  updateCloudDailyGoal,
} from './services/studyStatsApi';

const LS_KEYS = {
  cards: 'bb_flashcards_v1',
  history: 'bb_pronunciation_v1',
  dialogues: 'bb_custom_dialogues_v1',
  chat: 'bb_chat_v1',
  lang: 'bb_explain_lang_v1',
  studyLogs: 'bb_study_logs_v1',
  dailyGoal: 'bb_daily_goal_v1',
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('dialogues');
  const [explanationLang, setExplanationLang] = useState<ExplanationLang>(() =>
    readLocal<ExplanationLang>(LS_KEYS.lang, 'vi'),
  );

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [customDialogues, setCustomDialogues] = useState<BilingualDialogue[]>(() =>
    readLocal<BilingualDialogue[]>(LS_KEYS.dialogues, []),
  );
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>(() =>
    readLocal<FlashcardItem[]>(LS_KEYS.cards, SEED_FLASHCARDS),
  );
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
  ]);

  useEffect(() => {
    const unsubscribe = subscribeAuth(async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) return;

      try {
        await ensureUserProfile(nextUser, explanationLang);
        const [cloudCards, cloudLogs, coachChat, cafeChat, londonChat, sqlStats] =
          await Promise.all([
            fetchUserFlashcards(nextUser.uid),
            fetchUserPronunciationLogs(nextUser.uid),
            fetchUserChatMessages(nextUser.uid, 'grammar-coach'),
            fetchUserChatMessages(nextUser.uid, 'berlin-cafe'),
            fetchUserChatMessages(nextUser.uid, 'london-colleague'),
            fetchCloudStudyStats().catch(() => null),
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
    setActiveTab('pronunciation');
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

  const heroCopy = {
    vi: {
      kicker: 'English · Deutsch Bilingual Living Studio',
      title: 'Học song song tiếng Anh & tiếng Đức qua hội thoại đời thực.',
      subtitle:
        'Giao thoa ngôn ngữ mượt mà giữa English và Deutsch — tích hợp flashcard lặp lại ngắt quãng SM-2, AI chấm điểm phát âm từng âm vị và giải thích ngữ pháp đối chiếu chi tiết.',
      cta: 'Bắt đầu luyện phát âm AI',
    },
    en: {
      kicker: 'English · Deutsch Bilingual Living Studio',
      title: 'Learn English & Deutsch side by side through real daily speech.',
      subtitle:
        'A calm bilingual workspace uniting parallel English–German dialogues, SM-2 spaced-repetition flashcards, real-voice AI pronunciation scoring, and comparative grammar analysis.',
      cta: 'Open Pronunciation Coach',
    },
    de: {
      kicker: 'English · Deutsch Zweisprachiges Sprachstudio',
      title: 'Englisch & Deutsch im direkten Zusammenspiel meistern.',
      subtitle:
        'Parallele Alltagsdialoge, intelligente SM-2-Karteikarten, KI-Aussprachebewertung mit Audio-Feedback und vergleichende Grammatikanalyse.',
      cta: 'Aussprache-Coach starten',
    },
  }[explanationLang];

  return (
    <div id="studio-top" className="min-h-screen bg-[#F7F8FA] text-[#111827] flex flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        user={user}
        authLoading={!authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-8">
        {authError && (
          <div
            role="alert"
            className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg px-4 py-3 text-sm"
          >
            {authError}
          </div>
        )}

        {activeTab === 'dialogues' && (
          <section
            aria-label="Studio introduction"
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch"
          >
            <div className="lg:col-span-7 bg-white border border-[#E2E7EE] rounded-2xl p-6 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <p className="text-xs font-medium text-[#64748B]">
                  <span className="font-mono text-[#1D4ED8] font-semibold">EN</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#94A3B8]">↔</span>
                  <span className="font-mono text-[#B45309] font-semibold">DE</span>
                  <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">·</span>
                  <span>{heroCopy.kicker}</span>
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#111827] leading-[1.12] text-balance">
                  {heroCopy.title}
                </h1>
                <p className="text-[15px] sm:text-base text-[#4B5563] leading-relaxed max-w-[60ch]">
                  {heroCopy.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EEF1F5]">
                <button
                  type="button"
                  onClick={() => handleSelectTab('pronunciation')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
                >
                  {heroCopy.cta}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                <div className="flex items-center gap-4 text-xs text-[#64748B] tabular-nums">
                  <span>
                    <strong className="text-[#111827]">{allDialogues.length}</strong> dialogues
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-[#111827]">{deckStats.dueNow}</strong> cards due
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-[#111827]">{pronHistory.length}</strong> voice checks
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#E2E7EE] bg-[#EFF2F7] min-h-[240px]">
              {!heroImgFailed ? (
                <img
                  src={EDITORIAL_IMAGES.hero}
                  alt="Sunlit European bilingual study desk overlooking classic brick and modern glass architecture"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col justify-between p-8 bg-gradient-to-br from-[#EFF6FF] via-[#F7F8FA] to-[#FFFBEB]">
                  <span className="font-mono text-xs text-[#64748B]">EN ↔ DE</span>
                  <div>
                    <p className="font-display text-2xl font-bold text-[#111827]">Brücke &amp; Bridge</p>
                    <p className="text-sm text-[#4B5563] mt-1">Berlin · Munich · London · Oxford</p>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E7EE]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-[#64748B]">Explanation language</span>
            <div
              role="group"
              aria-label="Select grammar and coaching explanation language"
              className="inline-flex items-center p-1 bg-[#EFF2F7] rounded-lg"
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
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-[#64748B]">
            {user
              ? `Synced to cloud · ${user.displayName || user.email}`
              : 'Guest mode (saved locally) · Sign in to sync flashcards across devices'}
          </p>
        </div>

        {activeTab === 'dialogues' && (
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
            <DialogueStudio
              dialogues={allDialogues}
              explanationLang={explanationLang}
              onAddCustomDialogue={(d) => {
                setCustomDialogues((prev) => [d, ...prev]);
                recordStudyActivity('dialogue', 3);
              }}
              onSaveLineAsFlashcard={handleSaveLineAsFlashcard}
              onPracticeLinePronunciation={handlePracticeLinePronunciation}
            />
          </>
        )}

        {activeTab === 'flashcards' && (
          <FlashcardStudio
            cards={flashcards}
            explanationLang={explanationLang}
            onGradeCard={handleGradeCard}
            onAddCard={handleAddCard}
            onDeleteCard={handleDeleteCard}
          />
        )}

        {activeTab === 'pronunciation' && (
          <PronunciationStudio
            explanationLang={explanationLang}
            initialPrompt={pronPrompt}
            history={pronHistory}
            onRecordHistory={handleRecordPronunciation}
          />
        )}

        {activeTab === 'tutor' && (
          <AiTutorStudio
            explanationLang={explanationLang}
            turnsByPersona={turnsByPersona}
            onAppendTurns={handleAppendChatTurns}
            onClearPersonaHistory={handleClearChat}
          />
        )}
      </main>

      <footer className="border-t border-[#E2E7EE] bg-white mt-16">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <span>Brücke &amp; Bridge · English &amp; Deutsch Studio</span>
          <span>SM-2 Spaced Repetition · Comparative Grammar · AI Pronunciation &amp; Tutor</span>
        </div>
      </footer>
    </div>
  );
}
