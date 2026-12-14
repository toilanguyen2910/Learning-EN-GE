import type { FlashcardItem, FlashcardStatus, GermanGender, ReviewRating } from '../types';

export const DAY_MS = 24 * 60 * 60 * 1000;

export interface NewFlashcardInput {
  german: string;
  english: string;
  ipaDe?: string;
  ipaEn?: string;
  gender?: GermanGender;
  partOfSpeech?: string;
  category?: string;
  exampleDe?: string;
  exampleEn?: string;
  grammarNote?: string;
}

export interface FlashcardValidationResult {
  valid: boolean;
  errors: {
    german?: string;
    english?: string;
  };
}

export interface DeckStats {
  total: number;
  dueNow: number;
  newCount: number;
  learningCount: number;
  masteredCount: number;
  masteryPercent: number;
}

/**
 * Pure SM-2 spaced repetition calculation.
 * Returns updated interval, easeFactor, repetitions, nextReviewAt, and status.
 */
export function calculateNextReview(
  card: Pick<FlashcardItem, 'easeFactor' | 'intervalDays' | 'repetitions'>,
  rating: ReviewRating,
  nowMs: number = Date.now(),
): {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: number;
  status: FlashcardStatus;
} {
  let easeFactor = Math.max(1.3, Math.min(5.0, card.easeFactor || 2.5));
  let intervalDays = Math.max(0, Math.round(card.intervalDays || 0));
  let repetitions = Math.max(0, Math.round(card.repetitions || 0));

  if (rating === 'again') {
    repetitions = 0;
    intervalDays = 0;
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
    return {
      easeFactor,
      intervalDays,
      repetitions,
      nextReviewAt: nowMs + 10 * 60 * 1000, // 10 minutes
      status: 'learning',
    };
  }

  if (rating === 'hard') {
    repetitions = Math.max(1, repetitions);
    intervalDays = intervalDays === 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
    easeFactor = Math.max(1.3, Number((easeFactor - 0.15).toFixed(2)));
  } else if (rating === 'good') {
    repetitions += 1;
    if (repetitions === 1) {
      intervalDays = 1;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor));
    }
  } else {
    // easy
    repetitions += 1;
    if (repetitions === 1) {
      intervalDays = 4;
    } else if (repetitions === 2) {
      intervalDays = 10;
    } else {
      intervalDays = Math.max(2, Math.round(intervalDays * easeFactor * 1.3));
    }
    easeFactor = Math.min(5.0, Number((easeFactor + 0.15).toFixed(2)));
  }

  intervalDays = Math.min(3650, intervalDays);
  const status: FlashcardStatus =
    repetitions >= 3 && intervalDays >= 6 ? 'mastered' : 'learning';

  return {
    easeFactor,
    intervalDays,
    repetitions,
    nextReviewAt: nowMs + intervalDays * DAY_MS,
    status,
  };
}

export function getDueCards(cards: FlashcardItem[], nowMs: number = Date.now()): FlashcardItem[] {
  return [...cards]
    .filter((card) => card.nextReviewAt <= nowMs || card.status === 'new')
    .sort((a, b) => a.nextReviewAt - b.nextReviewAt);
}

export function computeDeckStats(cards: FlashcardItem[], nowMs: number = Date.now()): DeckStats {
  const total = cards.length;
  let dueNow = 0;
  let newCount = 0;
  let learningCount = 0;
  let masteredCount = 0;

  for (const card of cards) {
    if (card.nextReviewAt <= nowMs || card.status === 'new') dueNow += 1;
    if (card.status === 'new') newCount += 1;
    else if (card.status === 'learning') learningCount += 1;
    else if (card.status === 'mastered') masteredCount += 1;
  }

  const masteryPercent = total === 0 ? 0 : Math.round((masteredCount / total) * 100);
  return {
    total,
    dueNow,
    newCount,
    learningCount,
    masteredCount,
    masteryPercent,
  };
}

export function validateFlashcardInput(input: NewFlashcardInput): FlashcardValidationResult {
  const errors: FlashcardValidationResult['errors'] = {};
  const de = (input.german || '').trim();
  const en = (input.english || '').trim();

  if (!de) {
    errors.german = 'German phrase is required.';
  } else if (de.length > 240) {
    errors.german = 'German phrase must be 240 characters or fewer.';
  }

  if (!en) {
    errors.english = 'English equivalent is required.';
  } else if (en.length > 240) {
    errors.english = 'English equivalent must be 240 characters or fewer.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function sanitizeCardId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || `card_${Date.now()}`;
}

export function createFlashcardRecord(
  input: NewFlashcardInput,
  nowMs: number = Date.now(),
  id?: string,
): FlashcardItem {
  const validGenders: GermanGender[] = ['der', 'die', 'das', 'none'];
  const gender: GermanGender =
    input.gender && validGenders.includes(input.gender) ? input.gender : 'none';

  return {
    id: sanitizeCardId(id || `card_${nowMs}_${Math.random().toString(36).slice(2, 7)}`),
    german: input.german.trim().slice(0, 240),
    english: input.english.trim().slice(0, 240),
    ipaDe: (input.ipaDe || '').trim().slice(0, 160),
    ipaEn: (input.ipaEn || '').trim().slice(0, 160),
    gender,
    partOfSpeech: ((input.partOfSpeech || 'Phrase').trim() || 'Phrase').slice(0, 40),
    category: ((input.category || 'Everyday').trim() || 'Everyday').slice(0, 60),
    exampleDe: (input.exampleDe || '').trim().slice(0, 360),
    exampleEn: (input.exampleEn || '').trim().slice(0, 360),
    grammarNote: (input.grammarNote || '').trim().slice(0, 600),
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    nextReviewAt: nowMs,
    status: 'new',
  };
}
