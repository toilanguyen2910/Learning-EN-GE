import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { ExplanationLang, GrammarModule, GrammarQuizQuestion } from '../types';
import { generateAiGrammarQuiz, playNativeSpeech } from '../services/geminiApi';
import { calculateQuizScorePercent } from '../utils/grammarQuiz';

interface GrammarLabStudioProps {
  modules: GrammarModule[];
  explanationLang: ExplanationLang;
  initialModuleId?: string | null;
  onRecordPractice: () => void;
}

const COPY = {
  vi: {
    heading: 'Phòng Ngữ pháp Đối chiếu EN ↔ DE',
    subheading:
      'Tra cứu bảng cấu trúc song song tiếng Anh – tiếng Đức và làm bài tập trắc nghiệm có giải thích ngay lập tức.',
    modulesHeading: 'Chuyên đề Ngữ pháp',
    referenceTable: 'Bảng Đối chiếu Cấu trúc',
    proTipTitle: 'Mẹo ghi nhớ nhanh',
    quizHeading: 'Bài tập Trắc nghiệm Thực hành',
    questionOf: 'Câu',
    scoreLabel: 'Điểm phiên này',
    nextQuestion: 'Câu tiếp theo',
    restartQuiz: 'Làm lại bộ câu hỏi',
    generateMore: 'Tạo thêm 3 câu hỏi bằng AI',
    generating: 'Đang tạo câu hỏi AI…',
    quizComplete: 'Bạn đã hoàn thành toàn bộ câu hỏi chuyên đề này!',
    correct: 'Chính xác!',
    incorrect: 'Chưa đúng — xem giải thích bên dưới:',
  },
  en: {
    heading: 'Comparative Grammar Lab (EN ↔ DE)',
    subheading:
      'Master the structural differences between English and German with side-by-side reference tables and interactive quizzes.',
    modulesHeading: 'Grammar Modules',
    referenceTable: 'Comparative Reference Table',
    proTipTitle: 'Key Memory Rule',
    quizHeading: 'Interactive Grammar Drill',
    questionOf: 'Question',
    scoreLabel: 'Session Score',
    nextQuestion: 'Next Question',
    restartQuiz: 'Restart Quiz',
    generateMore: 'Generate 3 More AI Questions',
    generating: 'Generating AI questions…',
    quizComplete: 'You completed every question in this grammar module!',
    correct: 'Correct!',
    incorrect: 'Not quite — check the explanation below:',
  },
  de: {
    heading: 'Vergleichendes Grammatiklabor (EN ↔ DE)',
    subheading:
      'Verstehen Sie die wichtigsten Unterschiede zwischen Englisch und Deutsch mit klaren Vergleichstabellen und interaktiven Übungen.',
    modulesHeading: 'Grammatik-Module',
    referenceTable: 'Vergleichstabelle',
    proTipTitle: 'Merkhilfe',
    quizHeading: 'Interaktives Grammatik-Quiz',
    questionOf: 'Frage',
    scoreLabel: 'Punktestand',
    nextQuestion: 'Nächste Frage',
    restartQuiz: 'Quiz neu starten',
    generateMore: '3 weitere KI-Fragen erstellen',
    generating: 'KI-Fragen werden erstellt…',
    quizComplete: 'Sie haben alle Fragen dieses Moduls abgeschlossen!',
    correct: 'Richtig!',
    incorrect: 'Noch nicht ganz — siehe Erklärung unten:',
  },
};

export function GrammarLabStudio({
  modules,
  explanationLang,
  initialModuleId,
  onRecordPractice,
}: GrammarLabStudioProps) {
  const t = COPY[explanationLang];
  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    initialModuleId || modules[0]?.id || '',
  );
  const [aiQuestionsByModule, setAiQuestionsByModule] = useState<
    Record<string, GrammarQuizQuestion[]>
  >({});

  const [questionIndex, setQuestionIndex] = useState(0);
  const [chosenIndex, setChosenIndex] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [audioBusy, setAudioBusy] = useState<string | null>(null);

  useEffect(() => {
    if (initialModuleId && modules.some((m) => m.id === initialModuleId)) {
      setSelectedModuleId(initialModuleId);
      setQuestionIndex(0);
      setChosenIndex(null);
      setCorrectCount(0);
      setAnsweredCount(0);
      setFinished(false);
      setAiError('');
    }
  }, [initialModuleId, modules]);

  const activeModule = modules.find((m) => m.id === selectedModuleId) || modules[0];
  const allQuestions: GrammarQuizQuestion[] = activeModule
    ? [...activeModule.questions, ...(aiQuestionsByModule[activeModule.id] || [])]
    : [];
  const currentQuestion = allQuestions[questionIndex];

  const handleSwitchModule = (moduleId: string) => {
    setSelectedModuleId(moduleId);
    setQuestionIndex(0);
    setChosenIndex(null);
    setCorrectCount(0);
    setAnsweredCount(0);
    setFinished(false);
    setAiError('');
  };

  const handleSelectAnswer = (optionIdx: number) => {
    if (!currentQuestion || chosenIndex !== null) return;
    setChosenIndex(optionIdx);
    setAnsweredCount((prev) => prev + 1);
    if (optionIdx === currentQuestion.correctIndex) {
      setCorrectCount((prev) => prev + 1);
    }
    onRecordPractice();
  };

  const handleNext = () => {
    if (questionIndex + 1 < allQuestions.length) {
      setQuestionIndex((prev) => prev + 1);
      setChosenIndex(null);
    } else {
      setFinished(true);
    }
  };

  const handleRestart = () => {
    setQuestionIndex(0);
    setChosenIndex(null);
    setCorrectCount(0);
    setAnsweredCount(0);
    setFinished(false);
  };

  const handleGenerateAiQuestions = async () => {
    if (!activeModule) return;
    setAiLoading(true);
    setAiError('');
    try {
      const generated = await generateAiGrammarQuiz({
        moduleTitle: activeModule.title.en,
        cefrRange: activeModule.cefrRange,
        explanationLang,
      });
      if (generated.length === 0) {
        throw new Error('No quiz questions returned. Please try again.');
      }
      const nextStartIndex = allQuestions.length;
      setAiQuestionsByModule((prev) => ({
        ...prev,
        [activeModule.id]: [...(prev[activeModule.id] || []), ...generated],
      }));
      if (finished) {
        setFinished(false);
        setQuestionIndex(nextStartIndex);
        setChosenIndex(null);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI grammar questions.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleListenDe = async (key: string, text: string) => {
    setAudioBusy(key);
    try {
      await playNativeSpeech(text, 'de', false);
    } catch {
      // Non-blocking TTS failure in reference table
    } finally {
      setAudioBusy(null);
    }
  };

  const scorePercent = calculateQuizScorePercent(correctCount, answeredCount);

  return (
    <section aria-label={t.heading} className="space-y-8">
      <div className="space-y-1">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] dark:text-[#F8FAFC]">{t.heading}</h2>
        <p className="text-sm sm:text-[15px] text-[#4B5563] dark:text-[#CBD5E1] max-w-[68ch]">{t.subheading}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Navigation Rail: 5 Grammar Modules */}
        <aside aria-label={t.modulesHeading} className="lg:col-span-4 space-y-2.5">
          {modules.map((mod, idx) => {
            const isSelected = mod.id === activeModule?.id;
            const totalQ = mod.questions.length + (aiQuestionsByModule[mod.id]?.length || 0);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleSwitchModule(mod.id)}
                aria-pressed={isSelected}
                className={`w-full text-left rounded-xl border p-4 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:focus-visible:outline-[#60A5FA] ${
                  isSelected
                    ? 'bg-white dark:bg-[#111827] border-[#0F172A] dark:border-[#60A5FA] ring-1 ring-[#0F172A] dark:ring-[#60A5FA]'
                    : 'bg-white dark:bg-[#111827] border-[#E2E7EE] dark:border-[#1F2937] hover:border-[#94A3B8] dark:hover:border-[#475569]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8] mb-1">
                  <span className="font-mono font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">{mod.cefrRange}</span>
                  <span className="font-mono tabular-nums">
                    0{idx + 1} · {totalQ} Q
                  </span>
                </div>
                <p className="font-display text-[15px] font-semibold text-[#111827] dark:text-[#F8FAFC] leading-snug">
                  {mod.title[explanationLang]}
                </p>
                <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] mt-1 line-clamp-2">
                  {mod.tagline[explanationLang]}
                </p>
              </button>
            );
          })}
        </aside>

        {/* Right Main Content: Reference Table + Interactive Quiz */}
        {activeModule && (
          <div className="lg:col-span-8 space-y-6">
            {/* Editorial Reference Card */}
            <article className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-2xl p-6 sm:p-7 space-y-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  <BookOpen className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
                  <span className="font-mono font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    {activeModule.cefrRange}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{t.referenceTable}</span>
                </div>
                <h3 className="font-display text-2xl font-bold text-[#111827] dark:text-[#F8FAFC]">
                  {activeModule.title[explanationLang]}
                </h3>
                <p className="text-sm sm:text-[15px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  {activeModule.overview[explanationLang]}
                </p>
              </div>

              {/* Clean Responsive Comparison Table */}
              <div className="overflow-x-auto border border-[#E2E7EE] dark:border-[#1E293B] rounded-xl">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E7EE] dark:border-[#1E293B] text-xs font-semibold text-[#4B5563] dark:text-[#CBD5E1]">
                      {activeModule.tableHeaders.map((hdr, i) => (
                        <th key={i} className="px-4 py-3 whitespace-nowrap">
                          {hdr}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F5] dark:divide-[#1E293B]">
                    {activeModule.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#FAFBFD] dark:hover:bg-[#162033] align-top">
                        <td className="px-4 py-3 font-medium text-[#111827] dark:text-[#F8FAFC]">{row.label}</td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#B45309] dark:text-[#FBBF24]">
                          {row.german}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#1D4ED8] dark:text-[#60A5FA] font-medium">
                          {row.english}
                        </td>
                        <td className="px-4 py-3 space-y-0.5 min-w-[210px]">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-medium text-[#111827] dark:text-[#F8FAFC]">{row.exampleDe}</span>
                            <button
                              type="button"
                              onClick={() => handleListenDe(`${activeModule.id}-row-${idx}`, row.exampleDe)}
                              disabled={audioBusy === `${activeModule.id}-row-${idx}`}
                              aria-label={`Listen to German example: ${row.exampleDe}`}
                              className="p-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#B45309] dark:hover:text-[#FBBF24] shrink-0"
                            >
                              {audioBusy === `${activeModule.id}-row-${idx}` ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                          <p className="text-xs text-[#4B5563] dark:text-[#94A3B8]">{row.exampleEn}</p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Crisp Pro Tip Block (subtle tinted box, zero border-l-4) */}
              <div className="bg-[#FFFBEB] dark:bg-[#451A03]/40 border border-[#FDE68A] dark:border-[#92400E]/60 rounded-xl p-4 space-y-1">
                <p className="text-xs font-semibold text-[#B45309] dark:text-[#FBBF24]">{t.proTipTitle}</p>
                <p className="text-sm text-[#78350F] dark:text-[#FDE68A] leading-relaxed">
                  {activeModule.proTip[explanationLang]}
                </p>
              </div>
            </article>

            {/* Interactive Quiz Engine */}
            <div className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-2xl p-6 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EEF1F5] dark:border-[#1E293B]">
                <div>
                  <h4 className="font-display text-lg font-bold text-[#111827] dark:text-[#F8FAFC]">{t.quizHeading}</h4>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {t.questionOf} {Math.min(questionIndex + 1, allQuestions.length)} /{' '}
                    {allQuestions.length} · {t.scoreLabel}: {correctCount}/{answeredCount} (
                    {scorePercent}%)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateAiQuestions}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      {t.generating}
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {t.generateMore}
                    </>
                  )}
                </button>
              </div>

              {aiError && (
                <p
                  role="alert"
                  className="text-sm text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg px-4 py-2.5"
                >
                  {aiError}
                </p>
              )}

              {finished ? (
                <div className="py-6 text-center space-y-4">
                  <CheckCircle2 className="w-10 h-10 text-[#059669] dark:text-[#34D399] mx-auto" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-display text-2xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums">
                      {scorePercent}% ({correctCount} / {allQuestions.length})
                    </p>
                    <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1]">{t.quizComplete}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      {t.restartQuiz}
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateAiQuestions}
                      disabled={aiLoading}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] disabled:opacity-60 rounded-lg"
                    >
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                      {t.generateMore}
                    </button>
                  </div>
                </div>
              ) : (
                currentQuestion && (
                  <div className="space-y-4">
                    <p className="text-[15px] font-semibold text-[#111827] dark:text-[#F8FAFC] leading-snug">
                      {currentQuestion.prompt[explanationLang]}
                    </p>

                    {(currentQuestion.sentenceDe || currentQuestion.sentenceEn) && (
                      <div className="bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#1E293B] rounded-xl px-4 py-3 space-y-1">
                        {currentQuestion.sentenceDe && (
                          <p className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                            <span className="font-mono text-xs text-[#B45309] dark:text-[#FBBF24] mr-2">DE</span>
                            {currentQuestion.sentenceDe}
                          </p>
                        )}
                        {currentQuestion.sentenceEn && (
                          <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1]">
                            <span className="font-mono text-xs text-[#1D4ED8] dark:text-[#60A5FA] mr-2">EN</span>
                            {currentQuestion.sentenceEn}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2.5">
                      {currentQuestion.options.map((opt, idx) => {
                        const isSelected = chosenIndex === idx;
                        const isCorrect = idx === currentQuestion.correctIndex;
                        let style =
                          'bg-white dark:bg-[#0F172A] border-[#E2E7EE] dark:border-[#334155] text-[#111827] dark:text-[#F1F5F9] hover:border-[#0F172A] dark:hover:border-[#60A5FA] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]';

                        if (chosenIndex !== null) {
                          if (isCorrect) {
                            style =
                              'bg-[#ECFDF5] dark:bg-[#064E3B]/40 border-[#059669] dark:border-[#10B981] text-[#065F46] dark:text-[#A7F3D0] font-semibold';
                          } else if (isSelected && !isCorrect) {
                            style =
                              'bg-[#FEF2F2] dark:bg-[#450A0A]/45 border-[#DC2626] dark:border-[#EF4444] text-[#991B1B] dark:text-[#FCA5A5]';
                          } else {
                            style =
                              'bg-[#F8FAFC] dark:bg-[#0F172A]/50 border-[#EEF1F5] dark:border-[#1E293B] text-[#64748B] dark:text-[#64748B]';
                          }
                        }

                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleSelectAnswer(idx)}
                            disabled={chosenIndex !== null}
                            className={`w-full text-left px-4 py-3 text-sm border rounded-lg transition-colors flex items-center gap-3 ${style}`}
                          >
                            <span className="font-mono text-xs font-semibold opacity-70">
                              {String.fromCharCode(65 + idx)}.
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {chosenIndex !== null && (
                      <div
                        className={`rounded-xl p-4 space-y-3 text-sm ${
                          chosenIndex === currentQuestion.correctIndex
                            ? 'bg-[#ECFDF5] dark:bg-[#064E3B]/35 border border-[#A7F3D0] dark:border-[#065F46] text-[#065F46] dark:text-[#A7F3D0]'
                            : 'bg-[#FEF2F2] dark:bg-[#450A0A]/45 border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]'
                        }`}
                      >
                        <p className="font-semibold">
                          {chosenIndex === currentQuestion.correctIndex ? t.correct : t.incorrect}
                        </p>
                        <p className="leading-relaxed">
                          {currentQuestion.explanation[explanationLang]}
                        </p>
                        <div>
                          <button
                            type="button"
                            onClick={handleNext}
                            className="px-4 py-2 text-xs font-semibold text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] rounded-lg"
                          >
                            {t.nextQuestion}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
