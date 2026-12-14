import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  BookmarkPlus,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  Plus,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  BilingualDialogue,
  CefrLevel,
  DeepGrammarAnalysis,
  DialogueLine,
  ExplanationLang,
  PracticeLang,
} from '../types';
import { fetchDeepGrammar, generateCustomDialogue, playNativeSpeech } from '../services/geminiApi';
import { filterDialogues } from '../utils/dialogueUtils';

interface DialogueStudioProps {
  dialogues: BilingualDialogue[];
  explanationLang: ExplanationLang;
  initialDialogueId?: string | null;
  onAddCustomDialogue: (dialogue: BilingualDialogue) => void;
  onSaveLineAsFlashcard: (line: DialogueLine, scenario: string) => void;
  onPracticeLinePronunciation: (text: string, lang: PracticeLang) => void;
}

const LEVELS: Array<CefrLevel | 'ALL'> = ['ALL', 'A1', 'A2', 'B1', 'B2'];
type RoleplayMode = 'both' | 'hide-de' | 'hide-en';

const ROLEPLAY_COPY = {
  vi: {
    allLevels: 'Tất cả',
    searchPlaceholder: 'Tìm câu tiếng Anh hoặc Đức…',
    newAiBtn: 'Tạo hội thoại AI mới',
    roleplayLabel: 'Đóng vai',
    showBoth: 'Hiện cả 2',
    hideDe: 'Ẩn tiếng Đức',
    hideEn: 'Ẩn tiếng Anh',
    revealLine: 'Nhấn để hiện câu ẩn',
    saveCard: 'Lưu thẻ',
    saved: 'Đã lưu',
  },
  en: {
    allLevels: 'All Levels',
    searchPlaceholder: 'Search EN or DE phrases…',
    newAiBtn: 'New AI Dialogue',
    roleplayLabel: 'Roleplay',
    showBoth: 'Show Both',
    hideDe: 'Hide German',
    hideEn: 'Hide English',
    revealLine: 'Click to reveal hidden line',
    saveCard: 'Save Card',
    saved: 'Saved',
  },
  de: {
    allLevels: 'Alle Stufen',
    searchPlaceholder: 'EN- oder DE-Sätze suchen…',
    newAiBtn: 'Neuer KI-Dialog',
    roleplayLabel: 'Rollenspiel',
    showBoth: 'Beide zeigen',
    hideDe: 'DE ausblenden',
    hideEn: 'EN ausblenden',
    revealLine: 'Klicken zum Aufdecken',
    saveCard: 'Karte speichern',
    saved: 'Gespeichert',
  },
};

export function DialogueStudio({
  dialogues,
  explanationLang,
  initialDialogueId,
  onAddCustomDialogue,
  onSaveLineAsFlashcard,
  onPracticeLinePronunciation,
}: DialogueStudioProps) {
  const ui = ROLEPLAY_COPY[explanationLang];
  const [levelFilter, setLevelFilter] = useState<CefrLevel | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDialogueId, setSelectedDialogueId] = useState<string>(
    initialDialogueId || dialogues[0]?.id || '',
  );
  const [selectedLineId, setSelectedLineId] = useState<string>(dialogues[0]?.lines[0]?.id || '');
  const [roleplayMode, setRoleplayMode] = useState<RoleplayMode>('both');
  const [revealedLines, setRevealedLines] = useState<Record<string, boolean>>({});
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTopic, setCustomTopic] = useState('');
  const [customLevel, setCustomLevel] = useState<CefrLevel>('B1');
  const [customError, setCustomError] = useState('');
  const [generatingDialogue, setGeneratingDialogue] = useState(false);

  const [audioBusyKey, setAudioBusyKey] = useState<string | null>(null);
  const [audioError, setAudioError] = useState('');
  const [savedLineIds, setSavedLineIds] = useState<Record<string, boolean>>({});

  const [deepGrammarCache, setDeepGrammarCache] = useState<Record<string, DeepGrammarAnalysis>>({});
  const [grammarLoading, setGrammarLoading] = useState(false);
  const [grammarError, setGrammarError] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (initialDialogueId) {
      const target = dialogues.find((d) => d.id === initialDialogueId);
      if (target) {
        setLevelFilter('ALL');
        setSearchQuery('');
        setSelectedDialogueId(target.id);
        if (target.lines[0]) setSelectedLineId(target.lines[0].id);
        setRevealedLines({});
      }
    }
  }, [initialDialogueId, dialogues]);

  const filteredDialogues = useMemo(
    () => filterDialogues(dialogues, levelFilter, searchQuery),
    [dialogues, levelFilter, searchQuery],
  );

  const activeDialogue =
    filteredDialogues.find((d) => d.id === selectedDialogueId) ||
    filteredDialogues[0] ||
    dialogues[0];

  const activeLine =
    activeDialogue?.lines.find((l) => l.id === selectedLineId) || activeDialogue?.lines[0];

  const grammarCacheKey = activeLine ? `${activeLine.id}:${explanationLang}` : '';
  const deepAnalysis = grammarCacheKey ? deepGrammarCache[grammarCacheKey] : undefined;

  const handleSelectDialogue = (dialogue: BilingualDialogue) => {
    setSelectedDialogueId(dialogue.id);
    if (dialogue.lines[0]) {
      setSelectedLineId(dialogue.lines[0].id);
    }
    setRevealedLines({});
    setGrammarError('');
  };

  const handleListen = async (key: string, text: string, lang: PracticeLang) => {
    setAudioBusyKey(key);
    setAudioError('');
    try {
      await playNativeSpeech(text, lang, false);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to play pronunciation audio.');
    } finally {
      setAudioBusyKey(null);
    }
  };

  const handleDeepGrammar = async () => {
    if (!activeLine || !activeDialogue) return;
    setGrammarLoading(true);
    setGrammarError('');
    try {
      const result = await fetchDeepGrammar({
        english: activeLine.english,
        german: activeLine.german,
        context: `${activeDialogue.titleEn} (${activeDialogue.cityContext})`,
        explanationLang,
      });
      setDeepGrammarCache((prev) => ({
        ...prev,
        [`${activeLine.id}:${explanationLang}`]: result,
      }));
    } catch (err) {
      setGrammarError(err instanceof Error ? err.message : 'Could not analyze grammar.');
    } finally {
      setGrammarLoading(false);
    }
  };

  const handleCreateDialogue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTopic.trim()) {
      setCustomError('Enter a real-life scenario topic (e.g., "Renting a bicycle in Munich").');
      return;
    }
    setCustomError('');
    setGeneratingDialogue(true);
    try {
      const created = await generateCustomDialogue({
        topic: customTopic.trim(),
        cefrLevel: customLevel,
        explanationLang,
      });
      onAddCustomDialogue(created);
      setSelectedDialogueId(created.id);
      if (created.lines[0]) setSelectedLineId(created.lines[0].id);
      setCustomTopic('');
      setShowCustomForm(false);
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Failed to generate custom dialogue.');
    } finally {
      setGeneratingDialogue(false);
    }
  };

  const handleSaveCard = (line: DialogueLine) => {
    onSaveLineAsFlashcard(line, activeDialogue?.scenario || 'Dialogue');
    setSavedLineIds((prev) => ({ ...prev, [line.id]: true }));
  };

  return (
    <section aria-label="Bilingual Daily Dialogues" className="space-y-8">
      {/* Toolbar: Search, CEFR Filter, Custom Dialogue Action */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-none sm:w-72">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <label htmlFor="dialogue-search" className="sr-only">
              Search dialogues in English or German
            </label>
            <input
              id="dialogue-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={ui.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div
            role="group"
            aria-label="Filter dialogues by CEFR level"
            className="inline-flex items-center p-1 bg-[#EFF2F7] dark:bg-[#1E293B] rounded-lg"
          >
            {LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  levelFilter === lvl
                    ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                    : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                }`}
              >
                {lvl === 'ALL' ? ui.allLevels : lvl}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowCustomForm((prev) => !prev);
            setCustomError('');
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {ui.newAiBtn}
        </button>
      </div>

      {/* Collapsible Custom Dialogue Generator */}
      {showCustomForm && (
        <form
          onSubmit={handleCreateDialogue}
          className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Generate a Real-Life Bilingual Dialogue
            </h2>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[1fr_160px_auto] gap-3 items-start">
            <div>
              <label htmlFor="custom-dialogue-topic" className="block text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1] mb-1.5">
                Everyday situation (English, Deutsch, or Tiếng Việt)
              </label>
              <input
                id="custom-dialogue-topic"
                type="text"
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="e.g., Returning a winter coat at a Berlin boutique"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              />
            </div>
            <div>
              <label htmlFor="custom-dialogue-level" className="block text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1] mb-1.5">
                CEFR Level
              </label>
              <select
                id="custom-dialogue-level"
                value={customLevel}
                onChange={(e) => setCustomLevel(e.target.value as CefrLevel)}
                className="w-full px-3 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
              >
                <option value="A1">A1 · Beginner</option>
                <option value="A2">A2 · Elementary</option>
                <option value="B1">B1 · Intermediate</option>
                <option value="B2">B2 · Upper-Int</option>
                <option value="C1">C1 · Advanced</option>
              </select>
            </div>
            <div className="md:pt-6">
              <button
                type="submit"
                disabled={generatingDialogue}
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                {generatingDialogue ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Generating…
                  </>
                ) : (
                  'Create Dialogue'
                )}
              </button>
            </div>
          </div>
          {customError && (
            <p role="alert" className="text-sm text-[#B91C1C] dark:text-[#F87171] font-medium">
              {customError}
            </p>
          )}
        </form>
      )}

      {/* Scenario Selector Strip */}
      {filteredDialogues.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-[#111827] dark:text-[#F8FAFC]">
            No dialogues match your filter
          </p>
          <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1]">
            Clear your search or switch back to All Levels to browse everyday conversations.
          </p>
          <button
            type="button"
            onClick={() => {
              setLevelFilter('ALL');
              setSearchQuery('');
            }}
            className="px-4 py-2 text-sm font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDialogues.map((d) => {
              const isSelected = d.id === activeDialogue?.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleSelectDialogue(d)}
                  aria-pressed={isSelected}
                  className={`text-left rounded-xl border transition-all duration-150 overflow-hidden bg-white dark:bg-[#111827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA] ${
                    isSelected
                      ? 'border-[#0F172A] dark:border-[#60A5FA] ring-1 ring-[#0F172A] dark:ring-[#60A5FA]'
                      : 'border-[#E2E7EE] dark:border-[#1F2937] hover:border-[#94A3B8] dark:hover:border-[#475569]'
                  }`}
                >
                  {d.imageUrl && !failedImages[d.id] ? (
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFF2F7] dark:bg-[#0F172A]">
                      <img
                        src={d.imageUrl}
                        alt={`${d.titleEn} — ${d.cityContext}`}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [d.id]: true }))}
                        className="w-full h-full object-cover dark:brightness-90"
                      />
                    </div>
                  ) : (
                    <div className="aspect-[4/3] w-full bg-gradient-to-br from-[#EFF2F7] to-[#E2E7EE] dark:from-[#0F172A] dark:to-[#1E293B] flex flex-col justify-between p-4">
                      <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8]">{d.cefrLevel}</span>
                      <div className="space-y-0.5">
                        <p className="font-display text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] line-clamp-1">
                          {d.titleDe}
                        </p>
                        <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] line-clamp-1">{d.cityContext}</p>
                      </div>
                    </div>
                  )}
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      <span className="font-mono font-medium text-[#111827] dark:text-[#F8FAFC]">{d.cefrLevel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{d.scenario}</span>
                    </div>
                    <h3 className="font-display text-[15px] font-semibold text-[#111827] dark:text-[#F8FAFC] leading-snug line-clamp-1">
                      {d.titleEn}
                    </h3>
                    <p className="text-xs text-[#B45309] dark:text-[#FBBF24] font-medium line-clamp-1">{d.titleDe}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {audioError && (
            <div
              role="alert"
              className="bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5] rounded-lg px-4 py-3 text-sm"
            >
              {audioError}
            </div>
          )}

          {/* Two-Zone Split: Parallel Dialogue Reader (Left) + Grammar Breakdown Inspector (Right) */}
          {activeDialogue && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Zone: Parallel Conversation Lines */}
              <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl overflow-hidden">
                <div className="px-6 py-5 border-b border-[#E2E7EE] dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      <span className="font-mono font-medium text-[#111827] dark:text-[#F8FAFC]">
                        {activeDialogue.cefrLevel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeDialogue.cityContext}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{activeDialogue.lines.length} turns</span>
                    </div>
                    <h2 className="font-display text-2xl font-semibold text-[#111827] dark:text-[#F8FAFC]">
                      {activeDialogue.titleEn}
                    </h2>
                    <p className="text-sm font-medium text-[#B45309] dark:text-[#FBBF24]">{activeDialogue.titleDe}</p>
                  </div>

                  {/* Roleplay Practice Switcher */}
                  <div
                    role="group"
                    aria-label={ui.roleplayLabel}
                    className="inline-flex items-center p-1 bg-[#EFF2F7] dark:bg-[#1E293B] rounded-lg shrink-0 self-start sm:self-end"
                  >
                    {(
                      [
                        { id: 'both', label: ui.showBoth },
                        { id: 'hide-de', label: ui.hideDe },
                        { id: 'hide-en', label: ui.hideEn },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setRoleplayMode(m.id);
                          setRevealedLines({});
                        }}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          roleplayMode === m.id
                            ? 'bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] shadow-xs'
                            : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-[#EEF1F5] dark:divide-[#1E293B]">
                  {activeDialogue.lines.map((line, idx) => {
                    const isActive = line.id === activeLine?.id;
                    const isSaved = Boolean(savedLineIds[line.id]);
                    return (
                      <div
                        key={line.id}
                        className={`p-5 sm:p-6 transition-colors duration-150 ${
                          isActive
                            ? 'bg-[#F8FAFC] dark:bg-[#0F172A]'
                            : 'bg-white dark:bg-[#111827] hover:bg-[#FAFBFD] dark:hover:bg-[#162033]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLineId(line.id);
                              setGrammarError('');
                            }}
                            className="text-left text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] flex items-center gap-2"
                          >
                            <span className="font-mono tabular-nums text-[#111827] dark:text-[#F8FAFC]">
                              0{idx + 1}.
                            </span>
                            <span className="font-semibold text-[#111827] dark:text-[#F8FAFC]">{line.speaker}</span>
                            <span aria-hidden="true">·</span>
                            <span>{line.grammarTag}</span>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSaveCard(line)}
                              aria-label={`Save turn ${idx + 1} to flashcards`}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                                isSaved
                                  ? 'bg-[#ECFDF5] dark:bg-[#064E3B]/40 text-[#047857] dark:text-[#34D399]'
                                  : 'text-[#4B5563] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#EFF2F7] dark:hover:bg-[#1E293B]'
                              }`}
                            >
                              {isSaved ? (
                                <>
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  {ui.saved}
                                </>
                              ) : (
                                <>
                                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                  {ui.saveCard}
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Parallel Bilingual Block: Deutsch & English side by side with Roleplay Mode */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Deutsch Column */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
                                DE · Deutsch
                              </span>
                              <div className="flex items-center gap-1">
                                {roleplayMode === 'hide-de' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedLines((prev) => ({
                                        ...prev,
                                        [`${line.id}-de`]: !prev[`${line.id}-de`],
                                      }))
                                    }
                                    aria-label={`Toggle German visibility for line ${idx + 1}`}
                                    className="p-1.5 text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] rounded-md hover:bg-[#EFF2F7] dark:hover:bg-[#1E293B]"
                                  >
                                    {revealedLines[`${line.id}-de`] ? (
                                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                                    ) : (
                                      <Eye className="w-4 h-4" aria-hidden="true" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleListen(`${line.id}-de`, line.german, 'de')}
                                  disabled={audioBusyKey === `${line.id}-de`}
                                  aria-label={`Listen to German line ${idx + 1}`}
                                  className="p-1.5 text-[#4B5563] dark:text-[#94A3B8] hover:text-[#B45309] dark:hover:text-[#FBBF24] rounded-md hover:bg-[#FFFBEB] dark:hover:bg-[#451A03]/50 transition-colors"
                                >
                                  {audioBusyKey === `${line.id}-de` ? (
                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPracticeLinePronunciation(line.german, 'de')}
                                  aria-label={`Practice German pronunciation for line ${idx + 1}`}
                                  className="p-1.5 text-[#4B5563] dark:text-[#94A3B8] hover:text-[#B45309] dark:hover:text-[#FBBF24] rounded-md hover:bg-[#FFFBEB] dark:hover:bg-[#451A03]/50 transition-colors"
                                >
                                  <Mic className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                            {roleplayMode === 'hide-de' && !revealedLines[`${line.id}-de`] ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedLines((prev) => ({
                                    ...prev,
                                    [`${line.id}-de`]: true,
                                  }))
                                }
                                className="w-full py-4 px-3 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0B1120] text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:border-[#0F172A] dark:hover:border-[#60A5FA] transition-colors flex items-center justify-center gap-1.5"
                              >
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                {ui.revealLine}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLineId(line.id);
                                  setGrammarError('');
                                }}
                                className="text-left block w-full"
                              >
                                <p className="text-[15px] font-medium text-[#111827] dark:text-[#F8FAFC] leading-relaxed">
                                  {line.german}
                                </p>
                                <p className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                                  {line.ipaDe}
                                </p>
                              </button>
                            )}
                          </div>

                          {/* English Column */}
                          <div className="space-y-1.5 md:pl-4 md:border-l md:border-[#EEF1F5] dark:md:border-[#1E293B]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                                EN · English
                              </span>
                              <div className="flex items-center gap-1">
                                {roleplayMode === 'hide-en' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedLines((prev) => ({
                                        ...prev,
                                        [`${line.id}-en`]: !prev[`${line.id}-en`],
                                      }))
                                    }
                                    aria-label={`Toggle English visibility for line ${idx + 1}`}
                                    className="p-1.5 text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] rounded-md hover:bg-[#EFF2F7] dark:hover:bg-[#1E293B]"
                                  >
                                    {revealedLines[`${line.id}-en`] ? (
                                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                                    ) : (
                                      <Eye className="w-4 h-4" aria-hidden="true" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleListen(`${line.id}-en`, line.english, 'en')}
                                  disabled={audioBusyKey === `${line.id}-en`}
                                  aria-label={`Listen to English line ${idx + 1}`}
                                  className="p-1.5 text-[#4B5563] dark:text-[#94A3B8] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] rounded-md hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/40 transition-colors"
                                >
                                  {audioBusyKey === `${line.id}-en` ? (
                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPracticeLinePronunciation(line.english, 'en')}
                                  aria-label={`Practice English pronunciation for line ${idx + 1}`}
                                  className="p-1.5 text-[#4B5563] dark:text-[#94A3B8] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] rounded-md hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/40 transition-colors"
                                >
                                  <Mic className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                            {roleplayMode === 'hide-en' && !revealedLines[`${line.id}-en`] ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedLines((prev) => ({
                                    ...prev,
                                    [`${line.id}-en`]: true,
                                  }))
                                }
                                className="w-full py-4 px-3 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0B1120] text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:border-[#0F172A] dark:hover:border-[#60A5FA] transition-colors flex items-center justify-center gap-1.5"
                              >
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                {ui.revealLine}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLineId(line.id);
                                  setGrammarError('');
                                }}
                                className="text-left block w-full"
                              >
                                <p className="text-[15px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                                  {line.english}
                                </p>
                                <p className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                                  {line.ipaEn}
                                </p>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] dark:border-[#1E293B] flex items-center justify-between gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                          <span>Bridge: {line.bridgePair}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLineId(line.id);
                              setGrammarError('');
                            }}
                            className={`font-medium transition-colors whitespace-nowrap ${
                              isActive
                                ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                                : 'text-[#1D4ED8] dark:text-[#60A5FA] hover:underline'
                            }`}
                          >
                            {isActive ? 'Inspecting grammar' : 'Inspect grammar →'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Zone: Comparative Grammar Breakdown & Cultural Context */}
              <aside
                aria-label="Grammar Breakdown Inspector"
                className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl p-6 space-y-6 lg:sticky lg:top-24"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    <BookOpen className="w-3.5 h-3.5 text-[#111827] dark:text-[#F8FAFC]" aria-hidden="true" />
                    <span>Grammar Breakdown</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeLine?.grammarTag}</span>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    EN ↔ DE Structure Analysis
                  </h3>
                </div>

                {activeLine && (
                  <div className="space-y-5">
                    <div className="space-y-2 pb-5 border-b border-[#EEF1F5] dark:border-[#1E293B]">
                      <p className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] leading-relaxed">
                        <span className="font-mono text-xs text-[#B45309] dark:text-[#FBBF24] mr-2">DE</span>
                        {activeLine.german}
                      </p>
                      <p className="text-sm text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                        <span className="font-mono text-xs text-[#1D4ED8] dark:text-[#60A5FA] mr-2">EN</span>
                        {activeLine.english}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">Core Rule in Context</h4>
                      <p className="text-[15px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                        {activeLine.quickGrammarNote[explanationLang]}
                      </p>
                    </div>

                    <div className="space-y-2 pt-4 border-t border-[#EEF1F5] dark:border-[#1E293B]">
                      <h4 className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">Cultural &amp; Pragmatic Nuance</h4>
                      <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">
                        {activeDialogue.culturalTip[explanationLang]}
                      </p>
                    </div>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={handleDeepGrammar}
                        disabled={grammarLoading}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors"
                      >
                        {grammarLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            Analyzing grammar with AI…
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4" aria-hidden="true" />
                            {deepAnalysis ? 'Refresh Deep AI Grammar Breakdown' : 'Deep AI Grammar Breakdown'}
                          </>
                        )}
                      </button>
                    </div>

                    {grammarError && (
                      <p role="alert" className="text-sm text-[#B91C1C] dark:text-[#F87171]">
                        {grammarError}
                      </p>
                    )}

                    {deepAnalysis && (
                      <div className="space-y-5 pt-5 border-t border-[#E2E7EE] dark:border-[#1E293B]">
                        <div className="space-y-1.5">
                          <h4 className="font-display text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
                            Comparative Overview
                          </h4>
                          <p className="text-sm text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                            {deepAnalysis.summary}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4">
                          <div className="space-y-1">
                            <p className="font-mono text-xs font-medium text-[#B45309] dark:text-[#FBBF24]">
                              DE · {deepAnalysis.germanRuleTitle}
                            </p>
                            <p className="text-sm text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                              {deepAnalysis.germanRuleExplanation}
                            </p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-mono text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                              EN · {deepAnalysis.englishRuleTitle}
                            </p>
                            <p className="text-sm text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                              {deepAnalysis.englishRuleExplanation}
                            </p>
                          </div>
                        </div>

                        {deepAnalysis.chunks?.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                              Phrase Alignment
                            </h4>
                            <div className="divide-y divide-[#EEF1F5] dark:divide-[#1E293B] border-t border-b border-[#EEF1F5] dark:border-[#1E293B]">
                              {deepAnalysis.chunks.map((c, i) => (
                                <div key={i} className="py-2.5 text-sm space-y-0.5">
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span className="font-medium text-[#111827] dark:text-[#F8FAFC]">{c.de}</span>
                                    <span className="text-[#1D4ED8] dark:text-[#60A5FA] font-medium">{c.en}</span>
                                  </div>
                                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                                    <span className="font-mono text-[#374151] dark:text-[#CBD5E1]">{c.role}</span> · {c.note}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {deepAnalysis.variations?.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                              Natural Everyday Variations
                            </h4>
                            <div className="space-y-2.5">
                              {deepAnalysis.variations.map((v, i) => (
                                <div key={i} className="text-sm space-y-0.5">
                                  <p className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                    {v.register}
                                  </p>
                                  <p className="font-medium text-[#111827] dark:text-[#F8FAFC]">{v.de}</p>
                                  <p className="text-[#4B5563] dark:text-[#CBD5E1]">{v.en}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </aside>
            </div>
          )}
        </>
      )}
    </section>
  );
}
