export type ExplanationLang = 'vi' | 'en' | 'de';
export type PracticeLang = 'en' | 'de';
export type GermanGender = 'der' | 'die' | 'das' | 'none';
export type FlashcardStatus = 'new' | 'learning' | 'mastered';
export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';
export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
export type TutorPersona = 'grammar-coach' | 'berlin-cafe' | 'london-colleague';
export type StudioTab = 'dialogues' | 'flashcards' | 'pronunciation' | 'tutor';

export interface DialogueLine {
  id: string;
  speaker: string;
  english: string;
  german: string;
  ipaEn: string;
  ipaDe: string;
  grammarTag: string;
  quickGrammarNote: {
    vi: string;
    en: string;
    de: string;
  };
  bridgePair: string;
}

export interface BilingualDialogue {
  id: string;
  titleEn: string;
  titleDe: string;
  scenario: string;
  cityContext: string;
  cefrLevel: CefrLevel;
  imageUrl?: string;
  culturalTip: {
    vi: string;
    en: string;
    de: string;
  };
  lines: DialogueLine[];
  isCustom?: boolean;
}

export interface GrammarChunk {
  de: string;
  en: string;
  role: string;
  note: string;
}

export interface GrammarVariation {
  de: string;
  en: string;
  register: string;
}

export interface DeepGrammarAnalysis {
  summary: string;
  germanRuleTitle: string;
  germanRuleExplanation: string;
  englishRuleTitle: string;
  englishRuleExplanation: string;
  bridgeInsight: string;
  chunks: GrammarChunk[];
  variations: GrammarVariation[];
}

export interface FlashcardItem {
  id: string;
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
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: number;
  status: FlashcardStatus;
}

export interface PronunciationWordResult {
  word: string;
  status: 'correct' | 'needs_work' | 'missed';
  targetIpa: string;
  tip: string;
}

export interface PronunciationEvaluation {
  spokenTranscript: string;
  overallScore: number;
  accuracyScore: number;
  fluencyScore: number;
  intonationScore: number;
  feedbackSummary: string;
  bridgeComparison: string;
  articulationTips: string[];
  words: PronunciationWordResult[];
}

export interface PronunciationHistoryItem {
  id: string;
  language: PracticeLang;
  targetText: string;
  spokenTranscript: string;
  overallScore: number;
  accuracyScore: number;
  fluencyScore: number;
  intonationScore: number;
  feedbackSummary: string;
  createdAtMs: number;
}

export interface ChatTurn {
  id: string;
  persona: TutorPersona;
  role: 'user' | 'assistant';
  content: string;
  createdAtMs: number;
}
