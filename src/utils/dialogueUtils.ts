import type { BilingualDialogue, CefrLevel } from '../types';

export interface ScoreBand {
  label: string;
  tier: 'excellent' | 'solid' | 'developing';
  symbol: string;
}

export function classifyPronunciationScore(score: number): ScoreBand {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  if (clamped >= 85) {
    return { label: 'Native-like clarity', tier: 'excellent', symbol: '✓' };
  }
  if (clamped >= 65) {
    return { label: 'Clear & intelligible', tier: 'solid', symbol: '◐' };
  }
  return { label: 'Needs focused drill', tier: 'developing', symbol: '△' };
}

export function filterDialogues(
  dialogues: BilingualDialogue[],
  levelFilter: CefrLevel | 'ALL',
  searchQuery: string,
): BilingualDialogue[] {
  const q = searchQuery.trim().toLowerCase();
  return dialogues.filter((d) => {
    if (levelFilter !== 'ALL' && d.cefrLevel !== levelFilter) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      d.titleEn,
      d.titleDe,
      d.scenario,
      d.cityContext,
      ...d.lines.flatMap((l) => [l.english, l.german, l.grammarTag]),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function clampScore(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function computeAverageScore(scores: number[]): number {
  if (scores.length === 0) return 0;
  const total = scores.reduce((sum, s) => sum + clampScore(s), 0);
  return Math.round(total / scores.length);
}
