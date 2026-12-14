import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  BookmarkPlus,
  Check,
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
  onAddCustomDialogue: (dialogue: BilingualDialogue) => void;
  onSaveLineAsFlashcard: (line: DialogueLine, scenario: string) => void;
  onPracticeLinePronunciation: (text: string, lang: PracticeLang) => void;
}

const LEVELS: Array<CefrLevel | 'ALL'> = ['ALL', 'A2', 'B1', 'B2'];

export function DialogueStudio({
  dialogues,
  explanationLang,
  onAddCustomDialogue,
  onSaveLineAsFlashcard,
  onPracticeLinePronunciation,
}: DialogueStudioProps) {
  const [levelFilter, setLevelFilter] = useState<CefrLevel | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDialogueId, setSelectedDialogueId] = useState<string>(dialogues[0]?.id || '');
  const [selectedLineId, setSelectedLineId] = useState<string>(dialogues[0]?.lines[0]?.id || '');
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
              className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <label htmlFor="dialogue-search" className="sr-only">
              Search dialogues in English or German
            </label>
            <input
              id="dialogue-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search EN or DE phrases…"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E7EE] rounded-lg text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div
            role="group"
            aria-label="Filter dialogues by CEFR level"
            className="inline-flex items-center p-1 bg-[#EFF2F7] rounded-lg"
          >
            {LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  levelFilter === lvl
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {lvl === 'ALL' ? 'All Levels' : lvl}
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
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New AI Dialogue
        </button>
      </div>

      {/* Collapsible Custom Dialogue Generator */}
      {showCustomForm && (
        <form
          onSubmit={handleCreateDialogue}
          className="bg-white border border-[#E2E7EE] rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              Generate a Real-Life Bilingual Dialogue
            </h2>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="text-xs font-medium text-[#64748B] hover:text-[#111827]"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[1fr_160px_auto] gap-3 items-start">
            <div>
              <label htmlFor="custom-dialogue-topic" className="block text-xs font-medium text-[#4B5563] mb-1.5">
                Everyday situation (English, Deutsch, or Tiếng Việt)
              </label>
              <input
                id="custom-dialogue-topic"
                type="text"
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="e.g., Returning a winter coat at a Berlin boutique"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] border border-[#E2E7EE] rounded-lg text-[#111827] focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="custom-dialogue-level" className="block text-xs font-medium text-[#4B5563] mb-1.5">
                CEFR Level
              </label>
              <select
                id="custom-dialogue-level"
                value={customLevel}
                onChange={(e) => setCustomLevel(e.target.value as CefrLevel)}
                className="w-full px-3 py-2.5 text-sm bg-[#F7F8FA] border border-[#E2E7EE] rounded-lg text-[#111827] focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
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
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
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
            <p role="alert" className="text-sm text-[#B91C1C] font-medium">
              {customError}
            </p>
          )}
        </form>
      )}

      {/* Scenario Selector Strip */}
      {filteredDialogues.length === 0 ? (
        <div className="bg-white border border-[#E2E7EE] rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-[#111827]">
            No dialogues match your filter
          </p>
          <p className="text-sm text-[#4B5563]">
            Clear your search or switch back to All Levels to browse everyday conversations.
          </p>
          <button
            type="button"
            onClick={() => {
              setLevelFilter('ALL');
              setSearchQuery('');
            }}
            className="px-4 py-2 text-sm font-medium text-[#111827] bg-[#EFF2F7] hover:bg-[#E2E7EE] rounded-lg"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredDialogues.map((d) => {
              const isSelected = d.id === activeDialogue?.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleSelectDialogue(d)}
                  aria-pressed={isSelected}
                  className={`text-left rounded-xl border transition-all duration-150 overflow-hidden bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                    isSelected
                      ? 'border-[#0F172A] ring-1 ring-[#0F172A]'
                      : 'border-[#E2E7EE] hover:border-[#94A3B8]'
                  }`}
                >
                  {d.imageUrl && !failedImages[d.id] ? (
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFF2F7]">
                      <img
                        src={d.imageUrl}
                        alt={`${d.titleEn} — ${d.cityContext}`}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [d.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="aspect-[4/3] w-full bg-gradient-to-br from-[#EFF2F7] to-[#E2E7EE] flex flex-col justify-between p-4">
                      <span className="font-mono text-xs text-[#64748B]">{d.cefrLevel}</span>
                      <div className="space-y-0.5">
                        <p className="font-display text-sm font-semibold text-[#111827] line-clamp-1">
                          {d.titleDe}
                        </p>
                        <p className="text-xs text-[#4B5563] line-clamp-1">{d.cityContext}</p>
                      </div>
                    </div>
                  )}
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                      <span className="font-mono font-medium text-[#111827]">{d.cefrLevel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{d.scenario}</span>
                    </div>
                    <h3 className="font-display text-[15px] font-semibold text-[#111827] leading-snug line-clamp-1">
                      {d.titleEn}
                    </h3>
                    <p className="text-xs text-[#B45309] font-medium line-clamp-1">{d.titleDe}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {audioError && (
            <div
              role="alert"
              className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg px-4 py-3 text-sm"
            >
              {audioError}
            </div>
          )}

          {/* Two-Zone Split: Parallel Dialogue Reader (Left) + Grammar Breakdown Inspector (Right) */}
          {activeDialogue && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Zone: Parallel Conversation Lines */}
              <div className="lg:col-span-7 bg-white border border-[#E2E7EE] rounded-xl overflow-hidden">
                <div className="px-6 py-5 border-b border-[#E2E7EE] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#64748B]">
                      <span className="font-mono font-medium text-[#111827]">
                        {activeDialogue.cefrLevel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeDialogue.cityContext}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{activeDialogue.lines.length} turns</span>
                    </div>
                    <h2 className="font-display text-2xl font-semibold text-[#111827]">
                      {activeDialogue.titleEn}
                    </h2>
                    <p className="text-sm font-medium text-[#B45309]">{activeDialogue.titleDe}</p>
                  </div>
                </div>

                <div className="divide-y divide-[#EEF1F5]">
                  {activeDialogue.lines.map((line, idx) => {
                    const isActive = line.id === activeLine?.id;
                    const isSaved = Boolean(savedLineIds[line.id]);
                    return (
                      <div
                        key={line.id}
                        className={`p-5 sm:p-6 transition-colors duration-150 ${
                          isActive ? 'bg-[#F8FAFC]' : 'bg-white hover:bg-[#FAFBFD]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLineId(line.id);
                              setGrammarError('');
                            }}
                            className="text-left text-xs font-medium text-[#64748B] hover:text-[#111827] flex items-center gap-2"
                          >
                            <span className="font-mono tabular-nums text-[#111827]">
                              0{idx + 1}.
                            </span>
                            <span className="font-semibold text-[#111827]">{line.speaker}</span>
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
                                  ? 'bg-[#ECFDF5] text-[#047857]'
                                  : 'text-[#4B5563] hover:text-[#111827] hover:bg-[#EFF2F7]'
                              }`}
                            >
                              {isSaved ? (
                                <>
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  Saved
                                </>
                              ) : (
                                <>
                                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                  Save Card
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Parallel Bilingual Block: Deutsch & English side by side */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Deutsch Column */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-medium text-[#B45309]">
                                DE · Deutsch
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleListen(`${line.id}-de`, line.german, 'de')}
                                  disabled={audioBusyKey === `${line.id}-de`}
                                  aria-label={`Listen to German line ${idx + 1}`}
                                  className="p-1.5 text-[#4B5563] hover:text-[#B45309] rounded-md hover:bg-[#FFFBEB] transition-colors"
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
                                  className="p-1.5 text-[#4B5563] hover:text-[#B45309] rounded-md hover:bg-[#FFFBEB] transition-colors"
                                >
                                  <Mic className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLineId(line.id);
                                setGrammarError('');
                              }}
                              className="text-left block w-full"
                            >
                              <p className="text-[15px] font-medium text-[#111827] leading-relaxed">
                                {line.german}
                              </p>
                              <p className="font-mono text-xs text-[#64748B] mt-1">
                                {line.ipaDe}
                              </p>
                            </button>
                          </div>

                          {/* English Column */}
                          <div className="space-y-1.5 md:pl-4 md:border-l md:border-[#EEF1F5]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-medium text-[#1D4ED8]">
                                EN · English
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleListen(`${line.id}-en`, line.english, 'en')}
                                  disabled={audioBusyKey === `${line.id}-en`}
                                  aria-label={`Listen to English line ${idx + 1}`}
                                  className="p-1.5 text-[#4B5563] hover:text-[#1D4ED8] rounded-md hover:bg-[#EFF6FF] transition-colors"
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
                                  className="p-1.5 text-[#4B5563] hover:text-[#1D4ED8] rounded-md hover:bg-[#EFF6FF] transition-colors"
                                >
                                  <Mic className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLineId(line.id);
                                setGrammarError('');
                              }}
                              className="text-left block w-full"
                            >
                              <p className="text-[15px] text-[#374151] leading-relaxed">
                                {line.english}
                              </p>
                              <p className="font-mono text-xs text-[#64748B] mt-1">
                                {line.ipaEn}
                              </p>
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-3 text-xs text-[#64748B]">
                          <span>Bridge: {line.bridgePair}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLineId(line.id);
                              setGrammarError('');
                            }}
                            className={`font-medium transition-colors whitespace-nowrap ${
                              isActive
                                ? 'text-[#0F172A]'
                                : 'text-[#1D4ED8] hover:underline'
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
                className="lg:col-span-5 bg-white border border-[#E2E7EE] rounded-xl p-6 space-y-6 lg:sticky lg:top-24"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-[#64748B]">
                    <BookOpen className="w-3.5 h-3.5 text-[#111827]" aria-hidden="true" />
                    <span>Grammar Breakdown</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeLine?.grammarTag}</span>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#111827]">
                    EN ↔ DE Structure Analysis
                  </h3>
                </div>

                {activeLine && (
                  <div className="space-y-5">
                    <div className="space-y-2 pb-5 border-b border-[#EEF1F5]">
                      <p className="text-sm font-semibold text-[#111827] leading-relaxed">
                        <span className="font-mono text-xs text-[#B45309] mr-2">DE</span>
                        {activeLine.german}
                      </p>
                      <p className="text-sm text-[#374151] leading-relaxed">
                        <span className="font-mono text-xs text-[#1D4ED8] mr-2">EN</span>
                        {activeLine.english}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-[#64748B]">Core Rule in Context</h4>
                      <p className="text-[15px] text-[#374151] leading-relaxed">
                        {activeLine.quickGrammarNote[explanationLang]}
                      </p>
                    </div>

                    <div className="space-y-2 pt-4 border-t border-[#EEF1F5]">
                      <h4 className="text-xs font-semibold text-[#64748B]">Cultural &amp; Pragmatic Nuance</h4>
                      <p className="text-sm text-[#4B5563] leading-relaxed">
                        {activeDialogue.culturalTip[explanationLang]}
                      </p>
                    </div>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={handleDeepGrammar}
                        disabled={grammarLoading}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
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
                      <p role="alert" className="text-sm text-[#B91C1C]">
                        {grammarError}
                      </p>
                    )}

                    {deepAnalysis && (
                      <div className="space-y-5 pt-5 border-t border-[#E2E7EE]">
                        <div className="space-y-1.5">
                          <h4 className="font-display text-base font-semibold text-[#111827]">
                            Comparative Overview
                          </h4>
                          <p className="text-sm text-[#374151] leading-relaxed">
                            {deepAnalysis.summary}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4">
                          <div className="space-y-1">
                            <p className="font-mono text-xs font-medium text-[#B45309]">
                              DE · {deepAnalysis.germanRuleTitle}
                            </p>
                            <p className="text-sm text-[#374151] leading-relaxed">
                              {deepAnalysis.germanRuleExplanation}
                            </p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-mono text-xs font-medium text-[#1D4ED8]">
                              EN · {deepAnalysis.englishRuleTitle}
                            </p>
                            <p className="text-sm text-[#374151] leading-relaxed">
                              {deepAnalysis.englishRuleExplanation}
                            </p>
                          </div>
                        </div>

                        {deepAnalysis.chunks?.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="text-xs font-semibold text-[#64748B]">
                              Phrase Alignment
                            </h4>
                            <div className="divide-y divide-[#EEF1F5] border-t border-b border-[#EEF1F5]">
                              {deepAnalysis.chunks.map((c, i) => (
                                <div key={i} className="py-2.5 text-sm space-y-0.5">
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span className="font-medium text-[#111827]">{c.de}</span>
                                    <span className="text-[#1D4ED8] font-medium">{c.en}</span>
                                  </div>
                                  <p className="text-xs text-[#64748B]">
                                    <span className="font-mono text-[#374151]">{c.role}</span> · {c.note}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {deepAnalysis.variations?.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="text-xs font-semibold text-[#64748B]">
                              Natural Everyday Variations
                            </h4>
                            <div className="space-y-2.5">
                              {deepAnalysis.variations.map((v, i) => (
                                <div key={i} className="text-sm space-y-0.5">
                                  <p className="font-mono text-[11px] text-[#64748B]">
                                    {v.register}
                                  </p>
                                  <p className="font-medium text-[#111827]">{v.de}</p>
                                  <p className="text-[#4B5563]">{v.en}</p>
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
