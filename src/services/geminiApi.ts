import type {
  BilingualDialogue,
  CefrLevel,
  DeepGrammarAnalysis,
  ExplanationLang,
  GermanGender,
  GrammarQuizQuestion,
  PracticeLang,
  PronunciationEvaluation,
  TutorPersona,
} from '../types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

let activeAudio: HTMLAudioElement | null = null;
const ttsCache = new Map<string, string>();

export async function playNativeSpeech(
  text: string,
  language: PracticeLang,
  slow: boolean = false,
): Promise<void> {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }

  const cacheKey = `${language}:${slow ? 'slow' : 'normal'}:${text.trim()}`;
  let dataUrl = ttsCache.get(cacheKey);

  if (!dataUrl) {
    const res = await postJson<{ audioBase64: string; mimeType: string }>('/api/gemini/tts', {
      text,
      language,
      slow,
    });
    dataUrl = `data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`;
    ttsCache.set(cacheKey, dataUrl);
  }

  const audio = new Audio(dataUrl);
  activeAudio = audio;
  await audio.play();
}

export async function fetchDeepGrammar(params: {
  english: string;
  german: string;
  context: string;
  explanationLang: ExplanationLang;
}): Promise<DeepGrammarAnalysis> {
  return postJson<DeepGrammarAnalysis>('/api/gemini/grammar', params);
}

export async function generateCustomDialogue(params: {
  topic: string;
  cefrLevel: CefrLevel;
  explanationLang: ExplanationLang;
}): Promise<BilingualDialogue> {
  const raw = await postJson<{
    titleEn: string;
    titleDe: string;
    cityContext: string;
    cefrLevel: string;
    culturalTip: string;
    lines: Array<{
      speaker: string;
      english: string;
      german: string;
      ipaEn: string;
      ipaDe: string;
      grammarTag: string;
      quickGrammarNote: string;
      bridgePair: string;
    }>;
  }>('/api/gemini/dialogue', params);

  const nowId = `custom-${Date.now()}`;
  const validLevel: CefrLevel = ['A1', 'A2', 'B1', 'B2', 'C1'].includes(raw.cefrLevel)
    ? (raw.cefrLevel as CefrLevel)
    : params.cefrLevel;

  return {
    id: nowId,
    titleEn: raw.titleEn,
    titleDe: raw.titleDe,
    scenario: 'Custom Scenario',
    cityContext: raw.cityContext || 'Berlin · London',
    cefrLevel: validLevel,
    culturalTip: {
      vi: raw.culturalTip,
      en: raw.culturalTip,
      de: raw.culturalTip,
    },
    isCustom: true,
    lines: (raw.lines || []).map((l, idx) => ({
      id: `${nowId}-line-${idx + 1}`,
      speaker: l.speaker,
      english: l.english,
      german: l.german,
      ipaEn: l.ipaEn,
      ipaDe: l.ipaDe,
      grammarTag: l.grammarTag,
      quickGrammarNote: {
        vi: l.quickGrammarNote,
        en: l.quickGrammarNote,
        de: l.quickGrammarNote,
      },
      bridgePair: l.bridgePair,
    })),
  };
}

export async function autofillFlashcard(params: {
  term: string;
  explanationLang: ExplanationLang;
}): Promise<{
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
}> {
  const res = await postJson<{
    german: string;
    english: string;
    ipaDe: string;
    ipaEn: string;
    gender: string;
    partOfSpeech: string;
    category: string;
    exampleDe: string;
    exampleEn: string;
    grammarNote: string;
  }>('/api/gemini/flashcard-autofill', params);

  const gender: GermanGender = ['der', 'die', 'das', 'none'].includes(res.gender)
    ? (res.gender as GermanGender)
    : 'none';

  return { ...res, gender };
}

export async function evaluatePronunciation(params: {
  targetText: string;
  language: PracticeLang;
  audioBase64?: string;
  mimeType?: string;
  spokenAttemptText?: string;
  explanationLang: ExplanationLang;
}): Promise<PronunciationEvaluation> {
  return postJson<PronunciationEvaluation>('/api/gemini/pronunciation', params);
}

export async function sendTutorChat(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  persona: TutorPersona;
  explanationLang: ExplanationLang;
}): Promise<string> {
  const res = await postJson<{ reply: string }>('/api/gemini/chat', params);
  return res.reply || '';
}

export async function generateAiGrammarQuiz(params: {
  moduleTitle: string;
  cefrRange: string;
  explanationLang: ExplanationLang;
}): Promise<GrammarQuizQuestion[]> {
  const res = await postJson<{
    questions: Array<{
      id: string;
      prompt: string;
      sentenceDe?: string;
      sentenceEn?: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }>;
  }>('/api/gemini/grammar-quiz', params);

  return (res.questions || []).map((q) => ({
    id: q.id,
    prompt: { vi: q.prompt, en: q.prompt, de: q.prompt },
    sentenceDe: q.sentenceDe,
    sentenceEn: q.sentenceEn,
    options: q.options,
    correctIndex: q.correctIndex,
    explanation: { vi: q.explanation, en: q.explanation, de: q.explanation },
  }));
}

