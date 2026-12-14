import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  Play,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  ExplanationLang,
  PracticeLang,
  PronunciationEvaluation,
  PronunciationHistoryItem,
} from '../types';
import { PRONUNCIATION_DRILLS } from '../data/seedData';
import { evaluatePronunciation, playNativeSpeech } from '../services/geminiApi';
import {
  classifyPronunciationScore,
  computeAverageScore,
} from '../utils/dialogueUtils';

interface PronunciationStudioProps {
  explanationLang: ExplanationLang;
  initialPrompt: { text: string; language: PracticeLang } | null;
  history: PronunciationHistoryItem[];
  onRecordHistory: (item: PronunciationHistoryItem) => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function PronunciationStudio({
  explanationLang,
  initialPrompt,
  history,
  onRecordHistory,
}: PronunciationStudioProps) {
  const [language, setLanguage] = useState<PracticeLang>(initialPrompt?.language || 'de');
  const [targetText, setTargetText] = useState<string>(
    initialPrompt?.text || PRONUNCIATION_DRILLS[0].text,
  );
  const [activeIpa, setActiveIpa] = useState<string>(
    initialPrompt ? '' : PRONUNCIATION_DRILLS[0].ipa,
  );
  const [activeTranslation, setActiveTranslation] = useState<string>(
    initialPrompt ? '' : PRONUNCIATION_DRILLS[0].translation,
  );

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState('');

  const [ttsBusy, setTtsBusy] = useState<'normal' | 'slow' | null>(null);
  const [ttsError, setTtsError] = useState('');

  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState('');
  const [result, setResult] = useState<PronunciationEvaluation | null>(null);

  const [showTextDrill, setShowTextDrill] = useState(false);
  const [typedAttempt, setTypedAttempt] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (initialPrompt?.text) {
      setLanguage(initialPrompt.language);
      setTargetText(initialPrompt.text);
      setActiveIpa('');
      setActiveTranslation('');
      setResult(null);
      setRecordedBlob(null);
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt?.text, initialPrompt?.language]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close().catch(() => {});
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const drawIdleWave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width, height } = canvas;
    const isDark = document.documentElement.classList.contains('dark');
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = isDark ? '#334155' : '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();
  };

  useEffect(() => {
    if (!isRecording) drawIdleWave();
    const observer = new MutationObserver(() => {
      if (!isRecording) drawIdleWave();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [isRecording]);

  const startRecording = async () => {
    setMicError('');
    setEvalError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError(
        'Microphone capture is not supported in this browser. Use the Phonetic Text Check below instead.',
      );
      setShowTextDrill(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        setRecordedBlob(blob);
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        if (audioCtxRef.current) {
          audioCtxRef.current.close().catch(() => {});
          audioCtxRef.current = null;
        }
      };

      try {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        const buffer = new Uint8Array(analyser.frequencyBinCount);

        const renderFrame = () => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const g = canvas.getContext('2d');
          if (!g) return;
          analyser.getByteTimeDomainData(buffer);

          const isDark = document.documentElement.classList.contains('dark');
          g.clearRect(0, 0, canvas.width, canvas.height);
          g.lineWidth = 2;
          g.strokeStyle =
            language === 'de'
              ? isDark
                ? '#FBBF24'
                : '#B45309'
              : isDark
                ? '#60A5FA'
                : '#1D4ED8';
          g.beginPath();

          const sliceWidth = canvas.width / buffer.length;
          let x = 0;
          for (let i = 0; i < buffer.length; i++) {
            const v = buffer[i] / 128.0;
            const y = (v * canvas.height) / 2;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
            x += sliceWidth;
          }
          g.lineTo(canvas.width, canvas.height / 2);
          g.stroke();
          rafRef.current = requestAnimationFrame(renderFrame);
        };
        renderFrame();
      } catch {
        // Fallback smoothly if AudioContext is restricted
      }

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setMicError(
        err instanceof Error
          ? `Microphone permission denied or unavailable (${err.message}). You can also use Phonetic Text Check below.`
          : 'Microphone unavailable. You can use Phonetic Text Check below.',
      );
      setShowTextDrill(true);
    }
  };

  const stopRecording = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleReferencePlay = async (slow: boolean) => {
    if (!targetText.trim()) return;
    setTtsBusy(slow ? 'slow' : 'normal');
    setTtsError('');
    try {
      await playNativeSpeech(targetText, language, slow);
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : 'Unable to generate reference audio.');
    } finally {
      setTtsBusy(null);
    }
  };

  const handleEvaluateAudio = async () => {
    if (!targetText.trim()) {
      setEvalError('Enter a target sentence to practice first.');
      return;
    }
    if (!recordedBlob) {
      setEvalError('Record your voice first before running AI pronunciation scoring.');
      return;
    }

    setEvaluating(true);
    setEvalError('');
    try {
      const audioBase64 = await blobToBase64(recordedBlob);
      const evaluation = await evaluatePronunciation({
        targetText: targetText.trim(),
        language,
        audioBase64,
        mimeType: recordedBlob.type || 'audio/webm',
        explanationLang,
      });
      setResult(evaluation);
      onRecordHistory({
        id: `pron_${Date.now()}`,
        language,
        targetText: targetText.trim(),
        spokenTranscript: evaluation.spokenTranscript,
        overallScore: evaluation.overallScore,
        accuracyScore: evaluation.accuracyScore,
        fluencyScore: evaluation.fluencyScore,
        intonationScore: evaluation.intonationScore,
        feedbackSummary: evaluation.feedbackSummary,
        createdAtMs: Date.now(),
      });
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Pronunciation evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleEvaluateTextDrill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetText.trim()) {
      setEvalError('Enter a target sentence first.');
      return;
    }
    if (!typedAttempt.trim()) {
      setEvalError('Type your spoken attempt or phonetic reading to evaluate.');
      return;
    }

    setEvaluating(true);
    setEvalError('');
    try {
      const evaluation = await evaluatePronunciation({
        targetText: targetText.trim(),
        language,
        spokenAttemptText: typedAttempt.trim(),
        explanationLang,
      });
      setResult(evaluation);
      onRecordHistory({
        id: `pron_${Date.now()}`,
        language,
        targetText: targetText.trim(),
        spokenTranscript: evaluation.spokenTranscript,
        overallScore: evaluation.overallScore,
        accuracyScore: evaluation.accuracyScore,
        fluencyScore: evaluation.fluencyScore,
        intonationScore: evaluation.intonationScore,
        feedbackSummary: evaluation.feedbackSummary,
        createdAtMs: Date.now(),
      });
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Phonetic check failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const averageScore = useMemo(
    () => computeAverageScore(history.map((h) => h.overallScore)),
    [history],
  );

  const scoreBand = result ? classifyPronunciationScore(result.overallScore) : null;

  return (
    <section aria-label="AI Pronunciation Coach" className="space-y-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {PRONUNCIATION_DRILLS.map((drill) => {
          const isCurrent = targetText === drill.text && language === drill.language;
          return (
            <button
              key={drill.id}
              type="button"
              onClick={() => {
                setLanguage(drill.language);
                setTargetText(drill.text);
                setActiveIpa(drill.ipa);
                setActiveTranslation(drill.translation);
                setResult(null);
                setEvalError('');
              }}
              className={`text-left p-4 rounded-xl border bg-white dark:bg-[#111827] transition-colors ${
                isCurrent
                  ? 'border-[#0F172A] dark:border-[#60A5FA] ring-1 ring-[#0F172A] dark:ring-[#60A5FA]'
                  : 'border-[#E2E7EE] dark:border-[#1F2937] hover:border-[#94A3B8] dark:hover:border-[#475569]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs mb-1.5">
                <span
                  className={`font-mono font-semibold ${
                    drill.language === 'de'
                      ? 'text-[#B45309] dark:text-[#FBBF24]'
                      : 'text-[#1D4ED8] dark:text-[#60A5FA]'
                  }`}
                >
                  {drill.language === 'de' ? 'DE' : 'EN'}
                </span>
                <span aria-hidden="true" className="text-[#94A3B8] dark:text-[#64748B]">·</span>
                <span className="text-[#64748B] dark:text-[#94A3B8] truncate">{drill.focus}</span>
              </div>
              <p className="text-sm font-medium text-[#111827] dark:text-[#F8FAFC] line-clamp-2 leading-snug">
                {drill.text}
              </p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl font-semibold text-[#111827] dark:text-[#F8FAFC]">
                Speak &amp; Score Studio
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                Listen to native pacing, record your voice, and get AI phoneme-level coaching.
              </p>
            </div>
            <div className="inline-flex items-center p-1 bg-[#EFF2F7] dark:bg-[#1E293B] rounded-lg shrink-0 self-start">
              <button
                type="button"
                onClick={() => setLanguage('de')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  language === 'de'
                    ? 'bg-white dark:bg-[#0F172A] text-[#B45309] dark:text-[#FBBF24] shadow-xs'
                    : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                }`}
              >
                DE · Deutsch
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  language === 'en'
                    ? 'bg-white dark:bg-[#0F172A] text-[#1D4ED8] dark:text-[#60A5FA] shadow-xs'
                    : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                }`}
              >
                EN · English
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="pron-target-input" className="block text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1]">
              Practice sentence ({language === 'de' ? 'Standard Deutsch' : 'English'})
            </label>
            <textarea
              id="pron-target-input"
              rows={2}
              value={targetText}
              onChange={(e) => {
                setTargetText(e.target.value);
                setActiveIpa('');
                setActiveTranslation('');
              }}
              className="w-full px-4 py-2.5 text-base font-medium text-[#111827] dark:text-[#F8FAFC] bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-xl focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA] leading-relaxed"
            />
            {activeIpa && <p className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8]">{activeIpa}</p>}
            {activeTranslation && (
              <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1]">Parallel: {activeTranslation}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleReferencePlay(false)}
              disabled={ttsBusy !== null}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              {ttsBusy === 'normal' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
              Listen Native
            </button>
            <button
              type="button"
              onClick={() => handleReferencePlay(true)}
              disabled={ttsBusy !== null}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#374151] dark:text-[#CBD5E1] bg-white dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#60A5FA] disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              {ttsBusy === 'slow' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
              Slow Articulation
            </button>
          </div>

          {ttsError && (
            <p role="alert" className="text-xs text-[#B91C1C] dark:text-[#F87171]">
              {ttsError}
            </p>
          )}

          <div className="pt-4 border-t border-[#EEF1F5] dark:border-[#1E293B] space-y-3.5">
            <div className="bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#1E293B] rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span>{isRecording ? 'Recording live microphone input…' : 'Voice capture waveform'}</span>
                <span className="font-mono tabular-nums">
                  {String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:
                  {String(recordSeconds % 60).padStart(2, '0')}
                </span>
              </div>
              <canvas
                ref={canvasRef}
                width={560}
                height={58}
                data-testid="pronunciation-waveform"
                className="w-full h-[58px] block rounded"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!isRecording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  Start Recording
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Square className="w-4 h-4" aria-hidden="true" />
                  Stop Recording
                </button>
              )}

              {recordedUrl && !isRecording && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const audio = new Audio(recordedUrl);
                      void audio.play();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#111827] dark:text-[#F1F5F9] bg-[#EFF2F7] dark:bg-[#1E293B] hover:bg-[#E2E7EE] dark:hover:bg-[#334155] rounded-lg whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    Replay Take
                  </button>
                  <button
                    type="button"
                    onClick={handleEvaluateAudio}
                    disabled={evaluating}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg whitespace-nowrap"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        Scoring Audio…
                      </>
                    ) : (
                      'Score My Pronunciation'
                    )}
                  </button>
                </>
              )}
            </div>

            {micError && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs text-[#B45309] dark:text-[#FDE68A] bg-[#FFFBEB] dark:bg-[#451A03]/45 border border-[#FDE68A] dark:border-[#92400E] rounded-lg p-3"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{micError}</span>
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowTextDrill((prev) => !prev)}
                className="text-xs font-medium text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] underline underline-offset-4"
              >
                {showTextDrill
                  ? 'Hide text phonetic check'
                  : 'No microphone right now? Run a text phonetic check'}
              </button>

              {showTextDrill && (
                <form onSubmit={handleEvaluateTextDrill} className="mt-3 space-y-2.5">
                  <label htmlFor="typed-phonetic-input" className="block text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1]">
                    Type how you would say or recall the sentence
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="typed-phonetic-input"
                      type="text"
                      value={typedAttempt}
                      onChange={(e) => setTypedAttempt(e.target.value)}
                      placeholder="Type your spoken attempt…"
                      className="flex-1 px-3.5 py-2 text-sm bg-[#F7F8FA] dark:bg-[#0F172A] border border-[#E2E7EE] dark:border-[#334155] rounded-lg text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:border-[#1D4ED8] dark:focus:border-[#60A5FA]"
                    />
                    <button
                      type="submit"
                      disabled={evaluating}
                      className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg whitespace-nowrap"
                    >
                      {evaluating ? 'Checking…' : 'Check Phonetics'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {evalError && (
              <p role="alert" className="text-sm text-[#B91C1C] dark:text-[#F87171] font-medium">
                {evalError}
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl p-6 space-y-5">
            <h3 className="font-display text-lg font-semibold text-[#111827] dark:text-[#F8FAFC]">
              AI Pronunciation Assessment
            </h3>

            {!result ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-sm font-medium text-[#374151] dark:text-[#CBD5E1]">
                  Ready to evaluate your {language === 'de' ? 'Deutsch' : 'English'} speech
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-xs mx-auto leading-relaxed">
                  Record your voice and click Score My Pronunciation for accuracy, fluency, intonation, and word-by-word IPA feedback.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-end justify-between gap-4 pb-4 border-b border-[#EEF1F5] dark:border-[#1E293B]">
                  <div>
                    <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Overall Score</p>
                    <p className="font-display text-5xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums mt-1">
                      {result.overallScore}
                      <span className="text-lg font-normal text-[#94A3B8] dark:text-[#64748B]">/100</span>
                    </p>
                  </div>
                  {scoreBand && (
                    <div className="text-right">
                      <p className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                        {scoreBand.symbol} {scoreBand.label}
                      </p>
                      <p className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {language === 'de' ? 'DE · Hochdeutsch' : 'EN · English'}
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  {[
                    { label: 'Accuracy', value: result.accuracyScore },
                    { label: 'Fluency', value: result.fluencyScore },
                    { label: 'Intonation & Stress', value: result.intonationScore },
                  ].map((metric) => (
                    <div key={metric.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#374151] dark:text-[#CBD5E1]">{metric.label}</span>
                        <span className="font-mono tabular-nums text-[#111827] dark:text-[#F8FAFC]">
                          {metric.value}%
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[#EFF2F7] dark:bg-[#1E293B] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1D4ED8] dark:bg-[#3B82F6] rounded-full"
                          style={{ width: `${Math.max(4, Math.min(100, metric.value))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-3 border-t border-[#EEF1F5] dark:border-[#1E293B]">
                  <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">Heard Transcript</p>
                  <p className="text-sm font-medium text-[#111827] dark:text-[#F8FAFC]">
                    “{result.spokenTranscript || '—'}”
                  </p>
                  <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">
                    {result.feedbackSummary}
                  </p>
                </div>

                {result.words?.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-[#EEF1F5] dark:border-[#1E293B]">
                    <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">Word-by-Word IPA Check</p>
                    <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {result.words.map((w, idx) => (
                        <div key={idx} className="py-2 text-xs flex items-start justify-between gap-3">
                          <div>
                            <span className="font-semibold text-[#111827] dark:text-[#F8FAFC]">{w.word}</span>{' '}
                            <span className="font-mono text-[#64748B] dark:text-[#94A3B8]">{w.targetIpa}</span>
                            {w.tip && <p className="text-[#4B5563] dark:text-[#CBD5E1] mt-0.5">{w.tip}</p>}
                          </div>
                          <span
                            className={`font-mono shrink-0 ${
                              w.status === 'correct'
                                ? 'text-[#047857] dark:text-[#34D399]'
                                : w.status === 'needs_work'
                                  ? 'text-[#B45309] dark:text-[#FBBF24]'
                                  : 'text-[#B91C1C] dark:text-[#F87171]'
                            }`}
                          >
                            {w.status === 'correct'
                              ? '✓ Clear'
                              : w.status === 'needs_work'
                                ? '◐ Refine'
                                : '✕ Missed'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {result.articulationTips?.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-[#EEF1F5] dark:border-[#1E293B]">
                    <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">Articulation Coaching</p>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                      {result.articulationTips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.bridgeComparison && (
                  <div className="pt-3 border-t border-[#EEF1F5] dark:border-[#1E293B] text-xs text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">
                    <strong className="text-[#111827] dark:text-[#F8FAFC]">EN ↔ DE Sound Bridge:</strong>{' '}
                    {result.bridgeComparison}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
                Recent Practice ({history.length})
              </h3>
              {history.length > 0 && (
                <span className="font-mono text-xs text-[#4B5563] dark:text-[#CBD5E1] tabular-nums">
                  Avg {averageScore}/100
                </span>
              )}
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Your scored attempts will appear here so you can track accuracy over time.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {history.slice(0, 6).map((item) => (
                  <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#111827] dark:text-[#F8FAFC] truncate">
                        <span
                          className={`font-mono mr-1.5 ${
                            item.language === 'de'
                              ? 'text-[#B45309] dark:text-[#FBBF24]'
                              : 'text-[#1D4ED8] dark:text-[#60A5FA]'
                          }`}
                        >
                          {item.language.toUpperCase()}
                        </span>
                        {item.targetText}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                        {item.feedbackSummary}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] tabular-nums shrink-0">
                      {item.overallScore}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
