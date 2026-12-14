import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPronunciationScore,
  computeAverageScore,
  filterDialogues,
} from './dialogueUtils';
import type { BilingualDialogue } from '../types';

const sampleDialogues: BilingualDialogue[] = [
  {
    id: 'cafe',
    titleEn: 'Morning Coffee',
    titleDe: 'Morgenkaffee',
    scenario: 'Café',
    cityContext: 'Berlin & London',
    cefrLevel: 'A2',
    culturalTip: { vi: 'Tip', en: 'Tip', de: 'Tipp' },
    lines: [
      {
        id: 'l1',
        speaker: 'Guest',
        english: 'Could I have an oat flat white?',
        german: 'Hätten Sie einen Flat White mit Hafermilch?',
        ipaEn: '/kʊd aɪ hæv/',
        ipaDe: '/ˈhɛtn̩ ziː/',
        grammarTag: 'Konjunktiv II',
        quickGrammarNote: { vi: 'Ghi chú', en: 'Note', de: 'Hinweis' },
        bridgePair: 'Milch ↔ milk',
      },
    ],
  },
  {
    id: 'office',
    titleEn: 'Sprint Standup',
    titleDe: 'Tägliches Stand-up',
    scenario: 'Workplace',
    cityContext: 'Munich & Manchester',
    cefrLevel: 'B2',
    culturalTip: { vi: 'Tip', en: 'Tip', de: 'Tipp' },
    lines: [
      {
        id: 'l2',
        speaker: 'Lead',
        english: 'Let us wrap up the release notes.',
        german: 'Lass uns die Release-Notizen abschließen.',
        ipaEn: '/lɛt ʌs/',
        ipaDe: '/las ʊns/',
        grammarTag: 'Separable Verb',
        quickGrammarNote: { vi: 'Ghi chú', en: 'Note', de: 'Hinweis' },
        bridgePair: 'Notizen ↔ notes',
      },
    ],
  },
];

test('filterDialogues filters by CEFR level and bilingual query', () => {
  assert.equal(filterDialogues(sampleDialogues, 'ALL', '').length, 2);
  assert.equal(filterDialogues(sampleDialogues, 'B2', '').length, 1);
  assert.equal(filterDialogues(sampleDialogues, 'ALL', 'Hafermilch')[0].id, 'cafe');
  assert.equal(filterDialogues(sampleDialogues, 'A2', 'standup').length, 0);
});

test('classifyPronunciationScore maps scores to non-hue-only semantic bands', () => {
  assert.equal(classifyPronunciationScore(92).tier, 'excellent');
  assert.equal(classifyPronunciationScore(75).tier, 'solid');
  assert.equal(classifyPronunciationScore(48).tier, 'developing');
  assert.equal(computeAverageScore([80, 90, 100]), 90);
  assert.equal(computeAverageScore([]), 0);
});
