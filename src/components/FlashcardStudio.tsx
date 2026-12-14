import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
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

export function FlashcardStudio({
  cards,
  explanationLang,
  onGradeCard,
  onAddCard,
  onDeleteCard,
}: FlashcardStudioProps) {
  const [direction, setDirection] = useState<'de-en' | 'en-de'>('de-en');
  const [flipped, setFlipped] = useState(false);
  const [practiceAllMode, setPracticeAllMode] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAddForm, setShowAddForm] = useState(false);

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

  const stats = useMemo(() => computeDeckStats(cards), [cards]);
  const dueQueue = useMemo(() => getDueCards(cards), [cards]);
  const activeQueue = practiceAllMode ? cards : dueQueue.length > 0 ? dueQueue : [];
  const activeCard = activeQueue.length > 0 ? activeQueue[currentIndex % activeQueue.length] : null;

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
    setCurrentIndex((prev) => (practiceAllMode ? (prev + 1) % Math.max(1, cards.length) : 0));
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
      <div className="bg-white border border-[#E2E7EE] rounded-xl px-6 py-5 grid grid-cols-2 md:grid-cols-4 gap-6">
        <div>
          <p className="text-xs font-medium text-[#64748B]">Due for Review</p>
          <p className="font-display text-3xl font-bold text-[#111827] tabular-nums mt-1">
            {stats.dueNow}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#64748B]">In Progress</p>
          <p className="font-display text-3xl font-bold text-[#B45309] tabular-nums mt-1">
            {stats.learningCount + stats.newCount}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#64748B]">Mastered</p>
          <p className="font-display text-3xl font-bold text-[#1D4ED8] tabular-nums mt-1">
            {stats.masteredCount}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#64748B]">Deck Mastery</p>
          <p className="font-display text-3xl font-bold text-[#111827] tabular-nums mt-1">
            {stats.masteryPercent}%
          </p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-[#EFF2F7] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setDirection('de-en');
                setFlipped(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                direction === 'de-en'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Deutsch → English
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('en-de');
                setFlipped(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                direction === 'en-de'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              English → Deutsch
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setPracticeAllMode((prev) => !prev);
              setCurrentIndex(0);
              setFlipped(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#374151] bg-white border border-[#E2E7EE] hover:border-[#94A3B8] rounded-lg whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            {practiceAllMode ? `Practicing All (${cards.length})` : `Due Queue (${dueQueue.length})`}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAddForm((prev) => !prev);
            setFormErrors({});
            setAutofillError('');
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add Flashcard
        </button>
      </div>

      {/* Add Custom Flashcard Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          noValidate
          className="bg-white border border-[#E2E7EE] rounded-xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#111827]">
                Create a Bilingual Flashcard
              </h2>
              <p className="text-xs text-[#64748B]">
                Enter either language and use AI Auto-Fill for IPA, gender, and dual examples.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAiAutofill}
              disabled={autofillLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg whitespace-nowrap"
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
            <p role="alert" className="text-sm text-[#B91C1C]">
              {autofillError}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fc-german" className="block text-xs font-medium text-[#374151] mb-1">
                German (Deutsch) *
              </label>
              <input
                id="fc-german"
                type="text"
                value={german}
                onChange={(e) => setGerman(e.target.value)}
                placeholder="e.g., die Sehenswürdigkeit"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] border border-[#E2E7EE] rounded-lg focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
              {formErrors.german && (
                <p role="alert" className="text-xs text-[#B91C1C] mt-1">
                  {formErrors.german}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="fc-english" className="block text-xs font-medium text-[#374151] mb-1">
                English *
              </label>
              <input
                id="fc-english"
                type="text"
                value={english}
                onChange={(e) => setEnglish(e.target.value)}
                placeholder="e.g., landmark / sight"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] border border-[#E2E7EE] rounded-lg focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
              {formErrors.english && (
                <p role="alert" className="text-xs text-[#B91C1C] mt-1">
                  {formErrors.english}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="fc-gender" className="block text-xs font-medium text-[#374151] mb-1">
                German Gender / Type
              </label>
              <select
                id="fc-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as GermanGender)}
                className="w-full px-3 py-2.5 text-sm bg-[#F7F8FA] border border-[#E2E7EE] rounded-lg focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="none">None (Verb / Adjective / Phrase)</option>
                <option value="der">der (Masculine)</option>
                <option value="die">die (Feminine)</option>
                <option value="das">das (Neuter)</option>
              </select>
            </div>

            <div>
              <label htmlFor="fc-category" className="block text-xs font-medium text-[#374151] mb-1">
                Topic Category
              </label>
              <input
                id="fc-category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g., Travel & Rail"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] border border-[#E2E7EE] rounded-lg focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="fc-example-de" className="block text-xs font-medium text-[#374151] mb-1">
                German Example Sentence
              </label>
              <input
                id="fc-example-de"
                type="text"
                value={exampleDe}
                onChange={(e) => setExampleDe(e.target.value)}
                placeholder="Optional everyday German sentence"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] border border-[#E2E7EE] rounded-lg focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="fc-example-en" className="block text-xs font-medium text-[#374151] mb-1">
                English Example Sentence
              </label>
              <input
                id="fc-example-en"
                type="text"
                value={exampleEn}
                onChange={(e) => setExampleEn(e.target.value)}
                placeholder="Optional everyday English sentence"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] border border-[#E2E7EE] rounded-lg focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="fc-grammar" className="block text-xs font-medium text-[#374151] mb-1">
              Comparative Grammar Note
            </label>
            <textarea
              id="fc-grammar"
              rows={2}
              value={grammarNote}
              onChange={(e) => setGrammarNote(e.target.value)}
              placeholder="Plural form, case usage, or false-friend reminder…"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] border border-[#E2E7EE] rounded-lg focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 text-sm font-medium text-[#4B5563] hover:text-[#111827]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg"
            >
              Save to Deck
            </button>
          </div>
        </form>
      )}

      {audioError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg px-4 py-3 text-sm"
        >
          {audioError}
        </div>
      )}

      {/* Main SRS Flip Card Stage */}
      {activeCard ? (
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flip-scene">
            <div
              className={`flip-card-inner relative w-full min-h-[360px] ${
                flipped ? 'is-flipped' : ''
              }`}
            >
              {/* Front Face */}
              <div className="flip-card-face absolute inset-0 bg-white border border-[#E2E7EE] rounded-2xl p-6 sm:p-10 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-4 text-xs text-[#64748B]">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono font-semibold ${
                        direction === 'de-en' ? 'text-[#B45309]' : 'text-[#1D4ED8]'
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
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#111827] text-balance">
                    {direction === 'de-en' ? activeCard.german : activeCard.english}
                  </h2>
                  {(direction === 'de-en' ? activeCard.ipaDe : activeCard.ipaEn) && (
                    <p className="font-mono text-sm text-[#64748B]">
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
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#111827] bg-[#EFF2F7] hover:bg-[#E2E7EE] rounded-lg transition-colors"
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
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg transition-colors"
                  >
                    <RotateCw className="w-4 h-4" aria-hidden="true" />
                    Reveal Translation &amp; Examples
                  </button>
                </div>
              </div>

              {/* Back Face */}
              <div className="flip-card-face flip-card-back absolute inset-0 bg-white border border-[#0F172A] rounded-2xl p-6 sm:p-8 flex flex-col justify-between overflow-y-auto">
                <div className="flex items-center justify-between gap-4 text-xs text-[#64748B]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#111827]">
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
                    className="text-xs font-medium text-[#1D4ED8] hover:underline"
                  >
                    Flip back
                  </button>
                </div>

                <div className="space-y-4 my-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-[#EEF1F5]">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-medium text-[#B45309]">
                          DE · Deutsch
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePlay(`back-de-${activeCard.id}`, activeCard.german, 'de')}
                          aria-label="Listen to German term"
                          className="p-1 text-[#4B5563] hover:text-[#B45309]"
                        >
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="font-display text-xl font-bold text-[#111827]">
                        {activeCard.german}
                      </p>
                      {activeCard.ipaDe && (
                        <p className="font-mono text-xs text-[#64748B]">{activeCard.ipaDe}</p>
                      )}
                    </div>

                    <div className="space-y-1 sm:pl-4 sm:border-l sm:border-[#EEF1F5]">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-medium text-[#1D4ED8]">
                          EN · English
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePlay(`back-en-${activeCard.id}`, activeCard.english, 'en')}
                          aria-label="Listen to English term"
                          className="p-1 text-[#4B5563] hover:text-[#1D4ED8]"
                        >
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="font-display text-xl font-bold text-[#111827]">
                        {activeCard.english}
                      </p>
                      {activeCard.ipaEn && (
                        <p className="font-mono text-xs text-[#64748B]">{activeCard.ipaEn}</p>
                      )}
                    </div>
                  </div>

                  {(activeCard.exampleDe || activeCard.exampleEn) && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#64748B]">Everyday Usage Examples</p>
                      {activeCard.exampleDe && (
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-[#111827]">
                            <span className="font-mono text-xs text-[#B45309] mr-1.5">DE</span>
                            {activeCard.exampleDe}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              handlePlay(`ex-de-${activeCard.id}`, activeCard.exampleDe, 'de')
                            }
                            aria-label="Listen to German example sentence"
                            className="p-1 text-[#64748B] hover:text-[#B45309] shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                      {activeCard.exampleEn && (
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm text-[#4B5563]">
                            <span className="font-mono text-xs text-[#1D4ED8] mr-1.5">EN</span>
                            {activeCard.exampleEn}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              handlePlay(`ex-en-${activeCard.id}`, activeCard.exampleEn, 'en')
                            }
                            aria-label="Listen to English example sentence"
                            className="p-1 text-[#64748B] hover:text-[#1D4ED8] shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {activeCard.grammarNote && (
                    <p className="text-xs text-[#4B5563] leading-relaxed pt-2 border-t border-[#F1F5F9]">
                      <strong className="text-[#111827]">Grammar Bridge:</strong>{' '}
                      {activeCard.grammarNote}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* SM-2 Rating Controls */}
          <div className="bg-white border border-[#E2E7EE] rounded-xl p-4 sm:p-5">
            <p className="text-xs font-medium text-[#64748B] mb-3 text-center">
              {flipped
                ? 'How smoothly did you recall this card? SM-2 schedules your next review automatically.'
                : 'Flip the card first, then rate your recall to update your spaced repetition schedule.'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  { id: 'again', label: 'Again', sub: previewIntervals?.again || '10m', accent: 'hover:border-[#DC2626] hover:text-[#B91C1C]' },
                  { id: 'hard', label: 'Hard', sub: previewIntervals?.hard || '1d', accent: 'hover:border-[#D97706] hover:text-[#B45309]' },
                  { id: 'good', label: 'Good', sub: previewIntervals?.good || '1d', accent: 'hover:border-[#1D4ED8] hover:text-[#1D4ED8]' },
                  { id: 'easy', label: 'Easy', sub: previewIntervals?.easy || '4d', accent: 'hover:border-[#059669] hover:text-[#047857]' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => handleGrade(btn.id)}
                  className={`flex flex-col items-center justify-center py-2.5 px-3 rounded-lg border border-[#E2E7EE] bg-[#F7F8FA] text-[#111827] transition-colors ${btn.accent}`}
                >
                  <span className="text-sm font-semibold">{btn.label}</span>
                  <span className="font-mono text-xs text-[#64748B] tabular-nums">{btn.sub}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-xl mx-auto bg-white border border-[#E2E7EE] rounded-2xl p-10 text-center space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#111827]">
            All caught up for today
          </h2>
          <p className="text-sm text-[#4B5563]">
            You have reviewed every due card in your bilingual deck. Switch to Practice All or add new phrases from the dialogues.
          </p>
          <button
            type="button"
            onClick={() => {
              setPracticeAllMode(true);
              setCurrentIndex(0);
              setFlipped(false);
            }}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg"
          >
            Practice Entire Deck ({cards.length})
          </button>
        </div>
      )}

      {/* Full Deck Table / List */}
      <div className="bg-white border border-[#E2E7EE] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E7EE] flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-[#111827]">
            Your Bilingual Deck ({cards.length})
          </h3>
          <span className="text-xs text-[#64748B]">SM-2 Spaced Repetition</span>
        </div>
        <div className="divide-y divide-[#EEF1F5]">
          {cards.map((card) => (
            <div
              key={card.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAFBFD]"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className="font-semibold text-[#111827]">{card.german}</span>
                  <span aria-hidden="true" className="text-[#94A3B8]">↔</span>
                  <span className="text-[#1D4ED8] font-medium">{card.english}</span>
                </div>
                <p className="text-xs text-[#64748B] truncate">
                  {card.category} · {card.status} · interval {card.intervalDays}d
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handlePlay(`row-de-${card.id}`, card.german, 'de')}
                  aria-label={`Listen to German ${card.german}`}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#B45309] bg-[#FFFBEB] hover:bg-[#FEF3C7] rounded-md whitespace-nowrap"
                >
                  DE Audio
                </button>
                <button
                  type="button"
                  onClick={() => handlePlay(`row-en-${card.id}`, card.english, 'en')}
                  aria-label={`Listen to English ${card.english}`}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-md whitespace-nowrap"
                >
                  EN Audio
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCard(card.id)}
                  aria-label={`Delete flashcard ${card.german}`}
                  className="p-1.5 text-[#64748B] hover:text-[#DC2626] rounded-md"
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
