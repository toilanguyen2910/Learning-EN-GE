import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  getUserLessonProgress,
  getUserStudySnapshot,
  recordSqlStudyActivity,
  updateSqlDailyGoal,
  upsertSqlLessonProgress,
} from './src/db/studyStats.ts';
import {
  DATE_KEY_PATTERN,
  type StudyActivityType,
} from './src/utils/studyStats.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '15mb' }));

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared server-side Gemini clients (v1 default + v1beta for TTS)
function getAiClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;

function aiClient(): GoogleGenAI {
  if (!cachedAi) {
    cachedAi = getAiClient();
  }
  return cachedAi;
}

function ttsClient(): GoogleGenAI {
  if (!cachedTtsAi) {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    cachedTtsAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

function explanationLangLabel(code?: string): string {
  if (code === 'vi') return 'Vietnamese (Tiếng Việt)';
  if (code === 'de') return 'German (Deutsch)';
  return 'English';
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      message: 'Gemini API key is not configured in Settings > Secrets.',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API authentication failed. Please check your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'API rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unexpected server error while calling Gemini API.',
  };
}

// 1. Text-to-Speech (Native English / German pronunciation via gemini-3.8-flash-lite-tts)
app.post('/api/gemini/tts', async (req, res) => {
  try {
    const { text, language, slow } = req.body as {
      text?: string;
      language?: 'en' | 'de';
      slow?: boolean;
    };

    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }

    const cleanText = text.trim().slice(0, 500);
    const lang = language === 'de' ? 'de' : 'en';
    const voiceName = lang === 'de' ? 'Fenrir' : 'Kore';
    const style =
      lang === 'de'
        ? slow
          ? 'Clear, slow, articulated Standard German (Hochdeutsch) language teacher voice'
          : 'Natural, warm, crisp Standard German (Hochdeutsch) native speaker'
        : slow
          ? 'Clear, slow, articulated International English language coach voice'
          : 'Natural, warm, crisp British-International English native speaker';

    const response = await ttsClient().models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanText,
              speechMetadata: { style },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      return res.status(502).json({ error: 'No audio was returned by Gemini TTS.' });
    }

    return res.json({
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Detailed Comparative EN <-> DE Grammar Breakdown
app.post('/api/gemini/grammar', async (req, res) => {
  try {
    const { english, german, context, explanationLang } = req.body as {
      english?: string;
      german?: string;
      context?: string;
      explanationLang?: 'vi' | 'en' | 'de';
    };

    if (!english?.trim() || !german?.trim()) {
      return res.status(400).json({ error: 'Both English and German sentences are required.' });
    }

    const targetExplain = explanationLangLabel(explanationLang);

    const prompt = `You are a master comparative linguist teaching English and German (Deutsch) side by side.
Analyze this parallel everyday dialogue pair:
- English: "${english.trim()}"
- Deutsch: "${german.trim()}"
- Scenario context: "${(context || 'Everyday conversation').trim()}"

Write all explanations in ${targetExplain}, keeping cited English and German example words in their original languages.
Provide:
1. A concise structural summary comparing how English and German express this exact idea.
2. Key German grammar rules visible here (e.g., Akkusativ/Dativ/Nominativ case, V2 verb position, separable verb, modal verb bracket, polite Sie vs du).
3. Key English grammar/idiomatic notes visible here (e.g., tense aspect, modal politeness, phrasal verb, collocation).
4. Word-by-word or phrase-by-phrase alignment mapping German chunks to English equivalents with grammatical role.
5. Cognates or false friends to watch out for (if any) and 2 natural everyday variations.`;

    const response = await aiClient().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            germanRuleTitle: { type: Type.STRING },
            germanRuleExplanation: { type: Type.STRING },
            englishRuleTitle: { type: Type.STRING },
            englishRuleExplanation: { type: Type.STRING },
            bridgeInsight: { type: Type.STRING },
            chunks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  de: { type: Type.STRING },
                  en: { type: Type.STRING },
                  role: { type: Type.STRING },
                  note: { type: Type.STRING },
                },
                required: ['de', 'en', 'role', 'note'],
              },
            },
            variations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  de: { type: Type.STRING },
                  en: { type: Type.STRING },
                  register: { type: Type.STRING },
                },
                required: ['de', 'en', 'register'],
              },
            },
          },
          required: [
            'summary',
            'germanRuleTitle',
            'germanRuleExplanation',
            'englishRuleTitle',
            'englishRuleExplanation',
            'bridgeInsight',
            'chunks',
            'variations',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Custom Everyday Bilingual Dialogue Generator
app.post('/api/gemini/dialogue', async (req, res) => {
  try {
    const { topic, cefrLevel, explanationLang } = req.body as {
      topic?: string;
      cefrLevel?: string;
      explanationLang?: 'vi' | 'en' | 'de';
    };

    if (!topic?.trim()) {
      return res.status(400).json({ error: 'Please enter a real-life topic for the dialogue.' });
    }

    const level = ['A1', 'A2', 'B1', 'B2', 'C1'].includes(cefrLevel || '') ? cefrLevel : 'B1';
    const targetExplain = explanationLangLabel(explanationLang);

    const prompt = `Create a natural, realistic 6-turn everyday bilingual dialogue in both English and German (Deutsch) for this scenario:
Topic: "${topic.trim().slice(0, 160)}"
CEFR Level: ${level}
Write grammar focus notes and cultural tips in ${targetExplain}.
Each line must have natural idiomatic English and natural idiomatic German (not stiff word-for-word translation), accurate IPA for both, a concise grammar highlight, and 1 cognate/bridge note.`;

    const response = await aiClient().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            titleEn: { type: Type.STRING },
            titleDe: { type: Type.STRING },
            cityContext: { type: Type.STRING },
            cefrLevel: { type: Type.STRING },
            culturalTip: { type: Type.STRING },
            lines: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  speaker: { type: Type.STRING },
                  english: { type: Type.STRING },
                  german: { type: Type.STRING },
                  ipaEn: { type: Type.STRING },
                  ipaDe: { type: Type.STRING },
                  grammarTag: { type: Type.STRING },
                  quickGrammarNote: { type: Type.STRING },
                  bridgePair: { type: Type.STRING },
                },
                required: [
                  'speaker',
                  'english',
                  'german',
                  'ipaEn',
                  'ipaDe',
                  'grammarTag',
                  'quickGrammarNote',
                  'bridgePair',
                ],
              },
            },
          },
          required: ['titleEn', 'titleDe', 'cityContext', 'cefrLevel', 'culturalTip', 'lines'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Smart Flashcard AI Auto-Fill (Fast via gemini-3.5-flash-lite)
app.post('/api/gemini/flashcard-autofill', async (req, res) => {
  try {
    const { term, explanationLang } = req.body as {
      term?: string;
      explanationLang?: 'vi' | 'en' | 'de';
    };

    if (!term?.trim()) {
      return res.status(400).json({ error: 'Enter an English or German word or phrase first.' });
    }

    const targetExplain = explanationLangLabel(explanationLang);
    const prompt = `Given the English or German word/phrase "${term.trim().slice(0, 140)}", generate a complete bilingual EN-DE flashcard.
- Always provide both the German form (including article if it is a noun, e.g., "der Bahnhof") and the English equivalent.
- Set gender to "der", "die", "das", or "none" (for verbs, adjectives, phrases).
- Provide accurate IPA for both German and English.
- Provide a natural everyday example sentence in both German and English.
- Write the grammarNote in ${targetExplain} (concise, practical EN-DE comparison, max 300 characters).`;

    const response = await aiClient().models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            german: { type: Type.STRING },
            english: { type: Type.STRING },
            ipaDe: { type: Type.STRING },
            ipaEn: { type: Type.STRING },
            gender: { type: Type.STRING },
            partOfSpeech: { type: Type.STRING },
            category: { type: Type.STRING },
            exampleDe: { type: Type.STRING },
            exampleEn: { type: Type.STRING },
            grammarNote: { type: Type.STRING },
          },
          required: [
            'german',
            'english',
            'ipaDe',
            'ipaEn',
            'gender',
            'partOfSpeech',
            'category',
            'exampleDe',
            'exampleEn',
            'grammarNote',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. AI Pronunciation Scoring (Real Audio Multimodal + Phonetic Coaching)
app.post('/api/gemini/pronunciation', async (req, res) => {
  try {
    const {
      targetText,
      language,
      audioBase64,
      mimeType,
      spokenAttemptText,
      explanationLang,
    } = req.body as {
      targetText?: string;
      language?: 'en' | 'de';
      audioBase64?: string;
      mimeType?: string;
      spokenAttemptText?: string;
      explanationLang?: 'vi' | 'en' | 'de';
    };

    if (!targetText?.trim()) {
      return res.status(400).json({ error: 'Target sentence is required.' });
    }

    if (!audioBase64 && !spokenAttemptText?.trim()) {
      return res.status(400).json({ error: 'Please record your voice or enter a spoken attempt.' });
    }

    const lang = language === 'de' ? 'de' : 'en';
    const langFull = lang === 'de' ? 'German (Standard Hochdeutsch)' : 'English';
    const targetExplain = explanationLangLabel(explanationLang);

    const instruction = audioBase64
      ? `You are a strict, encouraging certified phonetics coach evaluating a learner's REAL audio recording in ${langFull}.
Target sentence: "${targetText.trim()}"
Listen carefully to the attached audio recording:
1. Transcribe literally what you actually hear (even if incomplete, mispronounced, or silent—if audio is silent or unintelligible, score honestly low and explain why).
2. Score overallScore, accuracyScore, fluencyScore, intonationScore from 0 to 100 honestly based on actual pronunciation quality.
3. Evaluate every word in the target sentence with status ("correct" | "needs_work" | "missed"), targetIpa, and a short coaching tip in ${targetExplain}.
4. Give 3 concrete mouth/tongue/airflow articulation tips in ${targetExplain} and 1 comparative English vs German pronunciation insight (bridgeComparison).`
      : `You are a phonetics coach evaluating a learner's phonetic/text recall attempt in ${langFull} (text mode without microphone).
Target sentence: "${targetText.trim()}"
Learner's typed/read attempt: "${spokenAttemptText?.trim()}"
1. Compare accuracy, word stress, and expected pronunciation pitfalls between the attempt and the target sentence.
2. Score overallScore, accuracyScore, fluencyScore, intonationScore from 0 to 100 fairly.
3. Evaluate each target word with status ("correct" | "needs_work" | "missed"), targetIpa, and a short tip in ${targetExplain}.
4. Give 3 concrete articulation tips in ${targetExplain} and 1 comparative English vs German pronunciation insight.`;

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (audioBase64) {
      parts.push({
        inlineData: {
          mimeType: mimeType || 'audio/webm',
          data: audioBase64,
        },
      });
    }
    parts.push({ text: instruction });

    const response = await aiClient().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            spokenTranscript: { type: Type.STRING },
            overallScore: { type: Type.INTEGER },
            accuracyScore: { type: Type.INTEGER },
            fluencyScore: { type: Type.INTEGER },
            intonationScore: { type: Type.INTEGER },
            feedbackSummary: { type: Type.STRING },
            bridgeComparison: { type: Type.STRING },
            articulationTips: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            words: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  word: { type: Type.STRING },
                  status: { type: Type.STRING },
                  targetIpa: { type: Type.STRING },
                  tip: { type: Type.STRING },
                },
                required: ['word', 'status', 'targetIpa', 'tip'],
              },
            },
          },
          required: [
            'spokenTranscript',
            'overallScore',
            'accuracyScore',
            'fluencyScore',
            'intonationScore',
            'feedbackSummary',
            'bridgeComparison',
            'articulationTips',
            'words',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. Multi-Turn Bilingual AI Tutor Chatbot (gemini-4-hydrogen)
app.post('/api/gemini/chat', async (req, res) => {
  try {
    const { messages, persona, explanationLang } = req.body as {
      messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
      persona?: 'grammar-coach' | 'berlin-cafe' | 'london-colleague';
      explanationLang?: 'vi' | 'en' | 'de';
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Conversation messages are required.' });
    }

    const targetExplain = explanationLangLabel(explanationLang);
    const personaInstructions: Record<string, string> = {
      'grammar-coach': `You are Clara, an expert bilingual English and German (Deutsch) comparative grammar coach at Brücke & Bridge Studio.
Always contrast how English and German solve the same grammatical idea (cases, word order, tenses, modals, cognates).
Use ${targetExplain} for explanations, keep cited English and German examples crystal clear with bolding and short bullet lists, and end with 1 quick practice micro-challenge.`,
      'berlin-cafe': `You are Lukas, a friendly barista and local friend in Berlin Mitte helping the learner practice everyday German (Deutsch) with an English bridge.
Respond primarily in natural conversational German (A2–B2 level), add a concise English parallel translation below, and if the learner makes a grammar or phrasing mistake, gently explain the correction in ${targetExplain}.`,
      'london-colleague': `You are Hannah, a warm British colleague in London helping the learner master fluent everyday & workplace English while noting helpful German (Deutsch) parallels.
Respond naturally in conversational English, include a brief German parallel phrase for key idioms, and explain subtle nuances in ${targetExplain}.`,
    };

    const systemInstruction =
      personaInstructions[persona || 'grammar-coach'] || personaInstructions['grammar-coach'];

    const recentMessages = messages.slice(-16).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '').slice(0, 4000) }],
    }));

    const response = await aiClient().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: recentMessages,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    return res.json({
      reply: response.text ?? '',
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 7. Cloud SQL Study Streak & Statistics Routes (Firebase Auth protected)
const VALID_ACTIVITY_TYPES: ReadonlySet<string> = new Set([
  'flashcard',
  'pronunciation',
  'dialogue',
  'tutor',
]);

app.get('/api/study-stats', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const snapshot = await getUserStudySnapshot(uid, email, displayName);
    return res.json(snapshot);
  } catch (error: unknown) {
    console.error('Failed to fetch study stats:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to load study statistics.';
    return res.status(500).json({ error: message });
  }
});

app.post('/api/study-stats/activity', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { studyDate, activityType, minutesDelta } = req.body as {
      studyDate?: unknown;
      activityType?: unknown;
      minutesDelta?: unknown;
    };

    if (typeof studyDate !== 'string' || !DATE_KEY_PATTERN.test(studyDate)) {
      return res.status(400).json({ error: 'A valid YYYY-MM-DD studyDate is required.' });
    }
    if (typeof activityType !== 'string' || !VALID_ACTIVITY_TYPES.has(activityType)) {
      return res.status(400).json({ error: 'Invalid study activityType.' });
    }
    const parsedMinutes =
      typeof minutesDelta === 'number' && Number.isFinite(minutesDelta)
        ? Math.max(0, Math.min(30, Math.round(minutesDelta)))
        : 2;

    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;

    const snapshot = await recordSqlStudyActivity({
      uid,
      email,
      displayName,
      studyDate,
      activityType: activityType as StudyActivityType,
      minutesDelta: parsedMinutes,
    });
    return res.json(snapshot);
  } catch (error: unknown) {
    console.error('Failed to record study activity:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to save study activity.';
    return res.status(500).json({ error: message });
  }
});

app.patch('/api/study-stats/goal', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { dailyGoal } = req.body as { dailyGoal?: unknown };
    if (
      typeof dailyGoal !== 'number' ||
      !Number.isFinite(dailyGoal) ||
      dailyGoal < 5 ||
      dailyGoal > 100
    ) {
      return res
        .status(400)
        .json({ error: 'dailyGoal must be a number between 5 and 100.' });
    }

    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;

    const snapshot = await updateSqlDailyGoal({
      uid,
      email,
      displayName,
      dailyGoal: Math.round(dailyGoal),
    });
    return res.json(snapshot);
  } catch (error: unknown) {
    console.error('Failed to update daily goal:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to update daily study goal.';
    return res.status(500).json({ error: message });
  }
});

// 8. AI Comparative Grammar Quiz Generator (gemini-4-hydrogen)
app.post('/api/gemini/grammar-quiz', async (req, res) => {
  try {
    const { moduleTitle, cefrRange, explanationLang } = req.body as {
      moduleTitle?: string;
      cefrRange?: string;
      explanationLang?: 'vi' | 'en' | 'de';
    };

    if (!moduleTitle || typeof moduleTitle !== 'string' || !moduleTitle.trim()) {
      return res.status(400).json({ error: 'A grammar topic title is required.' });
    }

    const safeTopic = moduleTitle.trim().slice(0, 140);
    const safeCefr = typeof cefrRange === 'string' ? cefrRange.trim().slice(0, 24) : 'A2 - B1';
    const targetExplain = explanationLangLabel(explanationLang);

    const prompt = `You are a bilingual English and German (Deutsch) linguist creating a short interactive quiz.
Topic: "${safeTopic}" (CEFR ${safeCefr}).
Create exactly 3 distinct, practical multiple-choice questions that test real English <-> German structural mastery on this topic.
Rules:
- Write the question prompt and concise explanation in ${targetExplain}.
- Keep German/English example sentences and all 4 answer options crisp and unambiguous.
- Exactly 4 options per question; correctIndex must be an integer 0, 1, 2, or 3.`;

    const response = await aiClient().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING },
                  sentenceDe: { type: Type.STRING },
                  sentenceEn: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['prompt', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{"questions":[]}').trim()) as {
      questions?: Array<{
        prompt: string;
        sentenceDe?: string;
        sentenceEn?: string;
        options: string[];
        correctIndex: number;
        explanation: string;
      }>;
    };

    const sanitized = (parsed.questions || [])
      .filter((q) => Array.isArray(q.options) && q.options.length >= 2)
      .slice(0, 3)
      .map((q, idx) => ({
        id: `ai-q-${Date.now()}-${idx}`,
        prompt: String(q.prompt || ''),
        sentenceDe: q.sentenceDe ? String(q.sentenceDe) : undefined,
        sentenceEn: q.sentenceEn ? String(q.sentenceEn) : undefined,
        options: q.options.slice(0, 4).map((o) => String(o)),
        correctIndex: Math.max(0, Math.min(q.options.length - 1, Math.round(q.correctIndex || 0))),
        explanation: String(q.explanation || ''),
      }));

    return res.json({ questions: sanitized });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 9. Cloud SQL Course Lesson Progress Routes (Firebase Auth protected)
const LESSON_ID_PATTERN = /^[a-z0-9-]{2,80}$/;

app.get('/api/progress', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const lessons = await getUserLessonProgress(uid, email, displayName);
    return res.json({ lessons });
  } catch (error: unknown) {
    console.error('Failed to fetch lesson progress:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to load lesson progress.';
    return res.status(500).json({ error: message });
  }
});

app.post('/api/progress/lesson', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { lessonId, score } = req.body as {
      lessonId?: unknown;
      score?: unknown;
    };

    if (typeof lessonId !== 'string' || !LESSON_ID_PATTERN.test(lessonId.trim())) {
      return res.status(400).json({ error: 'A valid lessonId is required.' });
    }
    const parsedScore =
      typeof score === 'number' && Number.isFinite(score)
        ? Math.max(0, Math.min(100, Math.round(score)))
        : 100;

    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;

    const lessons = await upsertSqlLessonProgress({
      uid,
      email,
      displayName,
      lessonId: lessonId.trim(),
      score: parsedScore,
    });
    return res.json({ lessons });
  } catch (error: unknown) {
    console.error('Failed to save lesson progress:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to save lesson progress.';
    return res.status(500).json({ error: message });
  }
});

// Mount Vite dev middleware or serve static production build
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Brücke & Bridge server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
