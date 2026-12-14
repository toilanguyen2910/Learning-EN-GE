import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Loader2,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  ExplanationLang,
  FlashcardItem,
  GermanGender,
  PracticeLang,
  ReviewRating,
} from '../types';
import { autofillFlashcard, playNativeSpeech } from '../services/geminiApi';
import {
  calculateNextReview,
  computeDeckStats,
  getDueCards,
  validateFlashcardInput,
} from '../utils/srs';

interface FlashcardStudioProps {
  cards: FlashcardItem[];
  explanationLang: ExplanationLang;
  initialCategory?: string | null;
  onGradeCard: (cardId: string, rating: ReviewRating) => void;
  onAddCard: (input: {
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
  }) => void;
  onDeleteCard: (cardId: string) => void;
}

const GENDER_LABELS: Record<GermanGender, string> = {
  der: 'der · Masculine',
  die: 'die · Feminine',
  das: 'das · Neuter',
  none: 'Phrase / Verb',
};

const FLASH_UI = {
  vi: {
    due: 'Cần ôn hôm nay',
    inProgress: 'Đang học',
    mastered: 'Đã thuộc',
    mastery: 'Tỉ lệ nắm vững',
    flipMode: 'Thẻ lật SM-2',
    quizMode: 'Trắc nghiệm nhanh',
    allTopics: 'Tất cả chủ đề',
    addCard: 'Thêm thẻ mới',
    quizPromptDe: 'Chọn nghĩa tiếng Anh tương ứng với từ/cụm tiếng Đức này:',
    quizPromptEn: 'Chọn từ/cụm tiếng Đức tương ứng với tiếng Anh này:',
    nextQuizCard: 'Câu tiếp theo',
    quizScore: 'Điểm trắc nghiệm',
    shortcutsHint: 'Phím tắt: Space để lật thẻ · 1–4 để đánh giá độ nhớ',
  },
  en: {
    due: 'Due for Review',
    inProgress: 'In Progress',
    mastered: 'Mastered',
    mastery: 'Deck Mastery',
    flipMode: 'SM-2 Flip Cards',
    quizMode: 'Quick Quiz Mode',
    allTopics: 'All Topics',
    addCard: 'Add Flashcard',
    quizPromptDe: 'Choose the matching English meaning for this German expression:',
    quizPromptEn: 'Choose the matching German expression for this English meaning:',
    nextQuizCard: 'Next Question',
    quizScore: 'Quiz Score',
    shortcutsHint: 'Shortcuts: Space to flip · 1–4 to rate recall',
  },
  de: {
    due: 'Heute fällig',
    inProgress: 'In Arbeit',
    mastered: 'Gemeistert',
    mastery: 'Fortschritt',
    flipMode: 'SM-2 Karteikarten',
    quizMode: 'Schnell-Quiz',
    allTopics: 'Alle Themen',
    addCard: 'Neue Karte',
    quizPromptDe: 'Wählen Sie die passende englische Bedeutung:',
    quizPromptEn: 'Wählen Sie den passenden deutschen Ausdruck:',
    nextQuizCard: 'Nächste Karte',
    quizScore: 'Quiz-Punkte',
    shortcutsHint: 'Tastenkürzel: Leertaste zum Wenden · 1–4 zum Bewerten',
  },
};

export function FlashcardStudio({
  cards,
  explanationLang,
  initialCategory,
  onGradeCard,
  onAddCard,
  onDeleteCard,
}: FlashcardStudioProps) {
  const ui = FLASH_UI[explanationLang];
  const [studyMode, setStudyMode] = useState<'flip' | 'quiz'>('flip');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory || 'ALL');
  const [direction, setDirection] = useState<'de-en' | 'en-de'>('de-en');
  const [flipped, setFlipped] = useState(false);
  const [practiceAllMode, setPracticeAllMode] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAddForm, setShowAddForm] = useState(false);

  // Quick Quiz state
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizChoiceId, setQuizChoiceId] = useState<string | null>(null);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizAnswered, setQuizAnswered] = useState(0);

  const [audioBusy, setAudioBusy] = useState<string | null>(null);
  const [audioError, setAudioError] = useState('');

  // Add card form state
  const [german, setGerman] = useState('');
  const [english, setEnglish] = useState('');
  const [ipaDe, setIpaDe] = useState('');
  const [ipaEn, setIpaEn] = useState('');
  const [gender, setGender] = useState<GermanGender>('none');
  const [partOfSpeech, setPartOfSpeech] = useState('Phrase');
  const [category, setCategory] = useState('Everyday');
  const [exampleDe, setExampleDe] = useState('');
  const [exampleEn, setExampleEn] = useState('');
  const [grammarNote, setGrammarNote] = useState('');
  const [formErrors, setFormErrors] = useState<{ german?: string; english?: string }>({});
  const [autofillLoading, setAutofillLoading] = useState(false);
  const [autofillError, setAutofillError] = useState('');

  useEffect(() => {
    if (initialCategory) {
      setSelectedCategory(initialCategory);
      setCurrentIndex(0);
      setQuizIndex(0);
      setQuizChoiceId(null);
      setFlipped(false);
    }
  }, [initialCategory]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of cards) {
      counts.set(c.category, (counts.get(c.category) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [cards]);

  const filteredCards = useMemo(
    () =>
      selectedCategory === 'ALL' ? cards : cards.filter((c) => c.category === selectedCategory),
    [cards, selectedCategory],
  );

  const stats = useMemo(() => computeDeckStats(filteredCards), [filteredCards]);
  const dueQueue = useMemo(() => getDueCards(filteredCards), [filteredCards]);
  const activeQueue = practiceAllMode ? filteredCards : dueQueue.length > 0 ? dueQueue : [];
  const activeCard = activeQueue.length > 0 ? activeQueue[currentIndex % activeQueue.length] : null;

  const quizCard =
    filteredCards.length > 0 ? filteredCards[quizIndex % filteredCards.length] : null;

  const quizOptions = useMemo(() => {
    if (!quizCard) return [];
    const distractors = cards
      .filter((c) => c.id !== quizCard.id)
      .sort((a, b) => {
        const scoreA = (a.id.charCodeAt(a.id.length - 1) + quizIndex * 7) % 19;
        const scoreB = (b.id.charCodeAt(b.id.length - 1) + quizIndex * 7) % 19;
        return scoreA - scoreB;
      })
      .slice(0, 3);
    return [quizCard, ...distractors].sort((a, b) => a.id.localeCompare(b.id));
  }, [cards, quizCard, quizIndex]);

  const previewIntervals = useMemo(() => {
    if (!activeCard) return null;
    const now = Date.now();
    return {
      again: '10m',
      hard: `${calculateNextReview(activeCard, 'hard', now).intervalDays}d`,
      good: `${calculateNextReview(activeCard, 'good', now).intervalDays}d`,
      easy: `${calculateNextReview(activeCard, 'easy', now).intervalDays}d`,
    };
  }, [activeCard]);

  useEffect(() => {
    if (studyMode !== 'flip' || showAddForm || !activeCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((prev) => !prev);
      } else if (e.key === '1') {
        handleGrade('again');
      } else if (e.key === '2') {
        handleGrade('hard');
      } else if (e.key === '3') {
        handleGrade('good');
      } else if (e.key === '4') {
        handleGrade('easy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studyMode, showAddForm, activeCard, practiceAllMode, filteredCards.length]);

  const handlePlay = async (key: string, text: string, lang: PracticeLang) => {
    if (!text.trim()) return;
    setAudioBusy(key);
    setAudioError('');
    try {
      await playNativeSpeech(text, lang, false);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to synthesize speech.');
    } finally {
      setAudioBusy(null);
    }
  };

  const handleGrade = (rating: ReviewRating) => {
    if (!activeCard) return;
    onGradeCard(activeCard.id, rating);
    setFlipped(false);
    setCurrentIndex((prev) =>
      practiceAllMode ? (prev + 1) % Math.max(1, filteredCards.length) : 0,
    );
  };

  const handleQuizAnswer = (chosenId: string) => {
    if (!quizCard || quizChoiceId !== null) return;
    setQuizChoiceId(chosenId);
    setQuizAnswered((prev) => prev + 1);
    const isRight = chosenId === quizCard.id;
    if (isRight) {
      setQuizCorrect((prev) => prev + 1);
      onGradeCard(quizCard.id, 'good');
    } else {
      onGradeCard(quizCard.id, 'again');
    }
  };

  const handleNextQuizCard = () => {
    setQuizChoiceId(null);
    setQuizIndex((prev) => (prev + 1) % Math.max(1, filteredCards.length));
  };

  const handleAiAutofill = async () => {
    const seedTerm = german.trim() || english.trim();
    if (!seedTerm) {
      setAutofillError('Type an English or German word first so AI can fill the full card.');
      return;
    }
    setAutofillError('');
    setAutofillLoading(true);
    try {
      const filled = await autofillFlashcard({
        term: seedTerm,
        explanationLang,
      });
      setGerman(filled.german);
      setEnglish(filled.english);
      setIpaDe(filled.ipaDe);
      setIpaEn(filled.ipaEn);
      setGender(filled.gender);
      setPartOfSpeech(filled.partOfSpeech);
      setCategory(filled.category);
      setExampleDe(filled.exampleDe);
      setExampleEn(filled.exampleEn);
      setGrammarNote(filled.grammarNote);
      setFormErrors({});
    } catch (err) {
      setAutofillError(err instanceof Error ? err.message : 'AI auto-fill failed.');
    } finally {
      setAutofillLoading(false);
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateFlashcardInput({ german, english });
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    onAddCard({
      german,
      english,
      ipaDe,
      ipaEn,
      gender,
      partOfSpeech,
      category,
      exampleDe,
      exampleEn,
      grammarNote,
    });

    setGerman('');
    setEnglish('');
    setIpaDe('');
    setIpaEn('');
    setGender('none');
    setPartOfSpeech('Phrase');
    setCategory('Everyday');
    setExampleDe('');
    setExampleEn('');
    setGrammarNote('');
    setFormErrors({});
    setShowAddForm(false);
  };

  return (
    <section aria-label="Smart Spaced Repetition Flashcards" className="space-y-8">
      {/* Clean Numeric KPI Strip (unboxed, tabular numerals) */}
      <div className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl px-6 py-5 grid grid-cols-2 md:grid-cols-4 gap-6">
        <div>
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{ui.due}</p>
          <p className="font-display text-3xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums mt-1">
            {stats.dueNow}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{ui.inProgress}</p>
          <p className="font-display text-3xl font-bold text-[#B45309] dark:text-[#FBBF24] tabular-nums mt-1">
            {stats.learningCount + stats.newCount}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{ui.mastered}</p>
          <p className="font-display text-3xl font-bold text-[#1D4ED8] dark:text-[#60A5FA] tabular-nums mt-1">
            {stats.masteredCount}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{ui.mastery}</p>
          <p className="font-display text-3xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums mt-1">
            {stats.masteryPercent}%
          </p>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div
        role="group"
        aria-label="Filter flashcards by topic category"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('ALL');
            setCurrentIndex(0);
            setQuizIndex(0);
            setQuizChoiceId(null);
            setFlipped(false);
          }}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
            selectedCategory === 'ALL'
              ? 'bg-[#0F172A] dark:bg-[#F1F5F9] text-white dark:text-[#0F172A] border-[#0F172A] dark:border-[#F1F5F9]'
              : 'bg-white dark:bg-[#111827] text-[#4B5563] dark:text-[#CBD5E1] border-[#E2E7EE] dark:border-[#1F2937] hover:border-[#94A3B8] dark:hover:border-[#475569]'
          }`}
        >
          {ui.allTopics} ({cards.length})
        </button>
        {categories.map(([cat, count]) => (
          <button
            key={cat}
            type="button"
            onClick={() => {
              setSelectedCategory(cat);
              setCurrentIndex(0);
              setQuizIndex(0);
              setQuizChoiceId(null);
              setFlipped(false);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              selectedCategory === cat
                ? 'bg-[#0F172A] dark:bg-[#F1F5F9] text-white dark:text-[#0F172A] border-[#0F172A] dark:border-[#F1F5F9]'
                : 'bg-white dark:bg-[#111827] text-[#4B5563] dark:text-[#CBD5E1] border-[#E2E7EE] dark:border-[#1F2937] hover:border-[#94A3B8] dark:hover:border-[#475569]'
            }`}
          >
            {cat} ({count})
          </button>
        ))}
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Flashcard study mode"
            className="inline-flex items-center p-1 bg-[#EFF2F7] dark:bg-[#1E293B] rounded-lg"
          >
            <button
              type="button"
              onClick={() => setStudyMode('flip')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                studyMode === 'flip'
                  ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                  : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {ui.flipMode}
            </button>
            <button
              type="button"
              onClick={() => {
                setStudyMode('quiz');
                setQuizChoiceId(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                studyMode === 'quiz'
                  ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                  : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {ui.quizMode}
            </button>
          </div>

          <div className="inline-flex items-center p-1 bg-[#EFF2F7] dark:bg-[#1E293B] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setDirection('de-en');
                setFlipped(false);
                setQuizChoiceId(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                direction === 'de-en'
                  ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                  : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
              }`}
            >
              Deutsch → English
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('en-de');
                setFlipped(false);
                setQuizChoiceId(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                direction === 'en-de'
                  ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                  : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
              }`}
            >
              English → Deutsch
            </button>
          </div>

          {studyMode === 'flip' && (
            <button
              type="button"
              onClick={() => {
                setPracticeAllMode((prev) => !prev);
                setCurrentIndex(0);
                setFlipped(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#374151] dark:text-[#CBD5E1] bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#60A5FA] rounded-lg whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              {practiceAllMode
                ? `All (${filteredCards.length})`
                : `Due (${dueQueue.length})`}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAddForm((prev) => !prev);
            setFormErrors({});
            setAutofillError('');
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {ui.addCard}
        </button>
      </div>

      {/* Add Custom Flashcard Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          noValidate
          className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-[#F8FAFC]">
                Create a Bilingual Flashcard
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Enter either language and use AI Auto-Fill for IPA, gender, and dual examples.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAiAutofill}
              disabled={autofillLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              {autofillLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              AI Auto-Fill
            </button>
          </div>

          {autofillError && (
            <p role="alert" className="text-sm text-[#B91C1C] dark:text-[#F87171]">
              {autofillError}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fc-german" className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1">
                German (Deutsch) *
              </label>
              <input
                id="fc-german"
                type="text"
                value={german}
                onChange={(e) => setGerman(e.target.value)}
                placeholder="e.g., die Sehenswürdigkeit"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              />
              {formErrors.german && (
                <p role="alert" className="text-xs text-[#B91C1C] dark:text-[#F87171] mt-1">
                  {formErrors.german}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="fc-english" className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1">
                English *
              </label>
              <input
                id="fc-english"
                type="text"
                value={english}
                onChange={(e) => setEnglish(e.target.value)}
                placeholder="e.g., landmark / sight"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              />
              {formErrors.english && (
                <p role="alert" className="text-xs text-[#B91C1C] dark:text-[#F87171] mt-1">
                  {formErrors.english}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="fc-gender" className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1">
                German Gender / Type
              </label>
              <select
                id="fc-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as GermanGender)}
                className="w-full px-3 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              >
                <option value="none">None (Verb / Adjective / Phrase)</option>
                <option value="der">der (Masculine)</option>
                <option value="die">die (Feminine)</option>
                <option value="das">das (Neuter)</option>
              </select>
            </div>

            <div>
              <label htmlFor="fc-category" className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1">
                Topic Category
              </label>
              <input
                id="fc-category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g., Travel & Rail"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              />
            </div>

            <div>
              <label htmlFor="fc-example-de" className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1">
                German Example Sentence
              </label>
              <input
                id="fc-example-de"
                type="text"
                value={exampleDe}
                onChange={(e) => setExampleDe(e.target.value)}
                placeholder="Optional everyday German sentence"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              />
            </div>

            <div>
              <label htmlFor="fc-example-en" className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1">
                English Example Sentence
              </label>
              <input
                id="fc-example-en"
                type="text"
                value={exampleEn}
                onChange={(e) => setExampleEn(e.target.value)}
                placeholder="Optional everyday English sentence"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="fc-grammar" className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1">
              Comparative Grammar Note
            </label>
            <textarea
              id="fc-grammar"
              rows={2}
              value={grammarNote}
              onChange={(e) => setGrammarNote(e.target.value)}
              placeholder="Plural form, case usage, or false-friend reminder…"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 text-sm font-medium text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] rounded-lg"
            >
              Save to Deck
            </button>
          </div>
        </form>
      )}

      {audioError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5] rounded-lg px-4 py-3 text-sm"
        >
          {audioError}
        </div>
      )}

      {/* Main Study Stage: Quick Quiz Mode OR SM-2 Flip Card */}
      {studyMode === 'quiz' && quizCard ? (
        <div className="max-w-3xl mx-auto bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>
              {quizCard.category} · {GENDER_LABELS[quizCard.gender]}
            </span>
            <span className="font-mono font-semibold text-[#111827] dark:text-[#F8FAFC] tabular-nums">
              {ui.quizScore}: {quizCorrect}/{quizAnswered}
            </span>
          </div>

          <div className="space-y-2 text-center py-2">
            <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
              {direction === 'de-en' ? ui.quizPromptDe : ui.quizPromptEn}
            </p>
            <h2 className="font-display text-3xl font-bold text-[#111827] dark:text-[#F8FAFC]">
              {direction === 'de-en' ? quizCard.german : quizCard.english}
            </h2>
            <p className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8]">
              {direction === 'de-en' ? quizCard.ipaDe : quizCard.ipaEn}
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() =>
                  handlePlay(
                    `quiz-${quizCard.id}`,
                    direction === 'de-en' ? quizCard.german : quizCard.english,
                    direction === 'de-en' ? 'de' : 'en',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg"
              >
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                {direction === 'de-en' ? 'DE Audio' : 'EN Audio'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {quizOptions.map((opt) => {
              const isChosen = quizChoiceId === opt.id;
              const isCorrect = opt.id === quizCard.id;
              let btnClass =
                'bg-white dark:bg-[#0F172A] border-[#E2E7EE] dark:border-[#334155] text-[#111827] dark:text-[#F1F5F9] hover:border-[#0F172A] dark:hover:border-[#60A5FA] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]';

              if (quizChoiceId !== null) {
                if (isCorrect) {
                  btnClass =
                    'bg-[#ECFDF5] dark:bg-[#064E3B]/40 border-[#059669] dark:border-[#10B981] text-[#065F46] dark:text-[#A7F3D0] font-semibold';
                } else if (isChosen && !isCorrect) {
                  btnClass =
                    'bg-[#FEF2F2] dark:bg-[#450A0A]/45 border-[#DC2626] dark:border-[#EF4444] text-[#991B1B] dark:text-[#FCA5A5]';
                } else {
                  btnClass =
                    'bg-[#F8FAFC] dark:bg-[#0F172A]/50 border-[#EEF1F5] dark:border-[#1E293B] text-[#64748B] dark:text-[#64748B]';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleQuizAnswer(opt.id)}
                  disabled={quizChoiceId !== null}
                  className={`p-4 text-left text-sm border rounded-xl transition-colors ${btnClass}`}
                >
                  {direction === 'de-en' ? opt.english : opt.german}
                </button>
              );
            })}
          </div>

          {quizChoiceId !== null && (
            <div className="pt-4 border-t border-[#EEF1F5] dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-[#34D399]" aria-hidden="true" />
                  {quizCard.german} ↔ {quizCard.english}
                </p>
                {quizCard.exampleDe && (
                  <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1]">
                    {quizCard.exampleDe} — {quizCard.exampleEn}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleNextQuizCard}
                className="px-4 py-2 text-sm font-medium text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] rounded-lg whitespace-nowrap shrink-0"
              >
                {ui.nextQuizCard}
              </button>
            </div>
          )}
        </div>
      ) : activeCard ? (
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flip-scene">
            <div
              className={`flip-card-inner relative w-full min-h-[360px] ${
                flipped ? 'is-flipped' : ''
              }`}
            >
              {/* Front Face */}
              <div className="flip-card-face absolute inset-0 bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-2xl p-6 sm:p-10 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono font-semibold ${
                        direction === 'de-en'
                          ? 'text-[#B45309] dark:text-[#FBBF24]'
                          : 'text-[#1D4ED8] dark:text-[#60A5FA]'
                      }`}
                    >
                      {direction === 'de-en' ? 'DE · Deutsch' : 'EN · English'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeCard.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{GENDER_LABELS[activeCard.gender]}</span>
                  </div>
                  <span className="font-mono tabular-nums">
                    Card {(currentIndex % activeQueue.length) + 1} / {activeQueue.length}
                  </span>
                </div>

                <div className="py-6 text-center space-y-3">
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#111827] dark:text-[#F8FAFC] text-balance">
                    {direction === 'de-en' ? activeCard.german : activeCard.english}
                  </h2>
                  {(direction === 'de-en' ? activeCard.ipaDe : activeCard.ipaEn) && (
                    <p className="font-mono text-sm text-[#64748B] dark:text-[#94A3B8]">
                      {direction === 'de-en' ? activeCard.ipaDe : activeCard.ipaEn}
                    </p>
                  )}
                  <div className="pt-2 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        handlePlay(
                          `front-${activeCard.id}`,
                          direction === 'de-en' ? activeCard.german : activeCard.english,
                          direction === 'de-en' ? 'de' : 'en',
                        )
                      }
                      disabled={audioBusy === `front-${activeCard.id}`}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg transition-colors"
                    >
                      {audioBusy === `front-${activeCard.id}` ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                      )}
                      Listen ({direction === 'de-en' ? 'Deutsch' : 'English'})
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] rounded-lg transition-colors"
                  >
                    <RotateCw className="w-4 h-4" aria-hidden="true" />
                    Reveal Translation &amp; Examples
                  </button>
                </div>
              </div>

              {/* Back Face */}
              <div className="flip-card-face flip-card-back absolute inset-0 bg-white dark:bg-[#111827] border border-[#0F172A] dark:border-[#60A5FA] rounded-2xl p-6 sm:p-8 flex flex-col justify-between overflow-y-auto">
                <div className="flex items-center justify-between gap-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#111827] dark:text-[#F8FAFC]">
                      EN ↔ DE Answer
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeCard.partOfSpeech}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Ease {activeCard.easeFactor.toFixed(2)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFlipped(false)}
                    className="text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline"
                  >
                    Flip back
                  </button>
                </div>

                <div className="space-y-4 my-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-[#EEF1F5] dark:border-[#1E293B]">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
                          DE · Deutsch
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePlay(`back-de-${activeCard.id}`, activeCard.german, 'de')}
                          aria-label="Listen to German term"
                          className="p-1 text-[#4B5563] dark:text-[#94A3B8] hover:text-[#B45309] dark:hover:text-[#FBBF24]"
                        >
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="font-display text-xl font-bold text-[#111827] dark:text-[#F8FAFC]">
                        {activeCard.german}
                      </p>
                      {activeCard.ipaDe && (
                        <p className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8]">{activeCard.ipaDe}</p>
                      )}
                    </div>

                    <div className="space-y-1 sm:pl-4 sm:border-l sm:border-[#EEF1F5] dark:sm:border-[#1E293B]">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                          EN · English
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePlay(`back-en-${activeCard.id}`, activeCard.english, 'en')}
                          aria-label="Listen to English term"
                          className="p-1 text-[#4B5563] dark:text-[#94A3B8] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA]"
                        >
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="font-display text-xl font-bold text-[#111827] dark:text-[#F8FAFC]">
                        {activeCard.english}
                      </p>
                      {activeCard.ipaEn && (
                        <p className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8]">{activeCard.ipaEn}</p>
                      )}
                    </div>
                  </div>

                  {(activeCard.exampleDe || activeCard.exampleEn) && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">Everyday Usage Examples</p>
                      {activeCard.exampleDe && (
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-[#111827] dark:text-[#F8FAFC]">
                            <span className="font-mono text-xs text-[#B45309] dark:text-[#FBBF24] mr-1.5">DE</span>
                            {activeCard.exampleDe}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              handlePlay(`ex-de-${activeCard.id}`, activeCard.exampleDe, 'de')
                            }
                            aria-label="Listen to German example sentence"
                            className="p-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#B45309] dark:hover:text-[#FBBF24] shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                      {activeCard.exampleEn && (
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1]">
                            <span className="font-mono text-xs text-[#1D4ED8] dark:text-[#60A5FA] mr-1.5">EN</span>
                            {activeCard.exampleEn}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              handlePlay(`ex-en-${activeCard.id}`, activeCard.exampleEn, 'en')
                            }
                            aria-label="Listen to English example sentence"
                            className="p-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {activeCard.grammarNote && (
                    <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B]">
                      <strong className="text-[#111827] dark:text-[#F8FAFC]">Grammar Bridge:</strong>{' '}
                      {activeCard.grammarNote}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* SM-2 Rating Controls */}
          <div className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl p-4 sm:p-5">
            <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] mb-3 text-center">
              {flipped
                ? 'How smoothly did you recall this card? SM-2 schedules your next review automatically.'
                : 'Flip the card first, then rate your recall to update your spaced repetition schedule.'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  { id: 'again', label: 'Again', sub: previewIntervals?.again || '10m', accent: 'hover:border-[#DC2626] dark:hover:border-[#EF4444] hover:text-[#B91C1C] dark:hover:text-[#F87171]' },
                  { id: 'hard', label: 'Hard', sub: previewIntervals?.hard || '1d', accent: 'hover:border-[#D97706] dark:hover:border-[#F59E0B] hover:text-[#B45309] dark:hover:text-[#FBBF24]' },
                  { id: 'good', label: 'Good', sub: previewIntervals?.good || '1d', accent: 'hover:border-[#1D4ED8] dark:hover:border-[#3B82F6] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA]' },
                  { id: 'easy', label: 'Easy', sub: previewIntervals?.easy || '4d', accent: 'hover:border-[#059669] dark:hover:border-[#10B981] hover:text-[#047857] dark:hover:text-[#34D399]' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => handleGrade(btn.id)}
                  className={`flex flex-col items-center justify-center py-2.5 px-3 rounded-lg border border-[#E2E7EE] dark:border-[#334155] bg-[#F7F8FA] dark:bg-[#0F172A] text-[#111827] dark:text-[#F1F5F9] transition-colors ${btn.accent}`}
                >
                  <span className="text-sm font-semibold">{btn.label}</span>
                  <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">{btn.sub}</span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#94A3B8] dark:text-[#64748B] text-center mt-3">{ui.shortcutsHint}</p>
          </div>
        </div>
      ) : (
        <div className="max-w-xl mx-auto bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-2xl p-10 text-center space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#111827] dark:text-[#F8FAFC]">
            All caught up for today
          </h2>
          <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1]">
            You have reviewed every due card in your bilingual deck. Switch to Practice All or add new phrases from the dialogues.
          </p>
          <button
            type="button"
            onClick={() => {
              setPracticeAllMode(true);
              setCurrentIndex(0);
              setFlipped(false);
            }}
            className="px-5 py-2.5 text-sm font-medium text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] rounded-lg"
          >
            Practice Entire Deck ({cards.length})
          </button>
        </div>
      )}

      {/* Full Deck Table / List */}
      <div className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E7EE] dark:border-[#1E293B] flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
            {selectedCategory === 'ALL'
              ? `Your Bilingual Deck (${filteredCards.length})`
              : `${selectedCategory} (${filteredCards.length})`}
          </h3>
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">SM-2 Spaced Repetition</span>
        </div>
        <div className="divide-y divide-[#EEF1F5] dark:divide-[#1E293B]">
          {filteredCards.map((card) => (
            <div
              key={card.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAFBFD] dark:hover:bg-[#162033]"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className="font-semibold text-[#111827] dark:text-[#F8FAFC]">{card.german}</span>
                  <span aria-hidden="true" className="text-[#94A3B8] dark:text-[#64748B]">↔</span>
                  <span className="text-[#1D4ED8] dark:text-[#60A5FA] font-medium">{card.english}</span>
                </div>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                  {card.category} · {card.status} · interval {card.intervalDays}d
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handlePlay(`row-de-${card.id}`, card.german, 'de')}
                  aria-label={`Listen to German ${card.german}`}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#B45309] dark:text-[#FBBF24] bg-[#FFFBEB] dark:bg-[#451A03]/50 hover:bg-[#FEF3C7] dark:hover:bg-[#78350F]/60 rounded-md whitespace-nowrap"
                >
                  DE Audio
                </button>
                <button
                  type="button"
                  onClick={() => handlePlay(`row-en-${card.id}`, card.english, 'en')}
                  aria-label={`Listen to English ${card.english}`}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/60 rounded-md whitespace-nowrap"
                >
                  EN Audio
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCard(card.id)}
                  aria-label={`Delete flashcard ${card.german}`}
                  className="p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#F87171] rounded-md"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
