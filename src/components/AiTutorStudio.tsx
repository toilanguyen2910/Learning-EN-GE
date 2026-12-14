import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Send, Trash2, Volume2 } from 'lucide-react';
import type { ChatTurn, ExplanationLang, PracticeLang, TutorPersona } from '../types';
import { playNativeSpeech, sendTutorChat } from '../services/geminiApi';
import { MarkdownView } from './MarkdownView';

interface AiTutorStudioProps {
  explanationLang: ExplanationLang;
  turnsByPersona: Record<TutorPersona, ChatTurn[]>;
  onAppendTurns: (persona: TutorPersona, newTurns: ChatTurn[]) => void;
  onClearPersonaHistory: (persona: TutorPersona) => void;
}

const PERSONAS: Array<{
  id: TutorPersona;
  name: string;
  role: string;
  accent: string;
  intro: string;
  starters: string[];
}> = [
  {
    id: 'grammar-coach',
    name: 'Clara',
    role: 'Comparative EN ↔ DE Grammar Coach',
    accent: 'text-[#111827]',
    intro:
      'Ask me anything comparing English and German grammar — Akkusativ vs Dativ, V2 word order, separable verbs, or false friends.',
    starters: [
      'Why does German move the verb to the end after "weil" while English does not?',
      'Compare Present Perfect in English vs Perfekt in German with 3 everyday examples.',
      'Explain "der / die / das" tricks and how Akkusativ changes masculine nouns.',
    ],
  },
  {
    id: 'berlin-cafe',
    name: 'Lukas',
    role: 'Berlin Café Partner (Deutsch + EN)',
    accent: 'text-[#B45309]',
    intro:
      'Guten Tag! Lass uns auf Deutsch plaudern — ich antworte natürlich auf Deutsch mit englischer Brücke und sanften Korrekturen.',
    starters: [
      'Hallo Lukas! Ich möchte einen Cappuccino bestellen und nach einem ruhigen Platz fragen.',
      'Wie frage ich am Berliner Hauptbahnhof höflich nach dem richtigen Gleis?',
      'Lass uns ein kurzes Gespräch über Hobbys und Wochenende auf B1-Niveau üben.',
    ],
  },
  {
    id: 'london-colleague',
    name: 'Hannah',
    role: 'London Colleague (English + DE)',
    accent: 'text-[#1D4ED8]',
    intro:
      'Hi there! Let’s practice natural everyday and workplace English while mapping tricky idioms straight back to Deutsch.',
    starters: [
      'How can I politely reschedule a meeting in natural British English (and its German equivalent)?',
      'Let’s roleplay a friendly small-talk chat before a team standup in London.',
      'Teach me 5 natural English phrasal verbs and their closest German separable verbs.',
    ],
  },
];

export function AiTutorStudio({
  explanationLang,
  turnsByPersona,
  onAppendTurns,
  onClearPersonaHistory,
}: AiTutorStudioProps) {
  const [persona, setPersona] = useState<TutorPersona>('grammar-coach');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [ttsBusyId, setTtsBusyId] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const activePersona = PERSONAS.find((p) => p.id === persona) || PERSONAS[0];
  const messages = turnsByPersona[persona] || [];

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSend = async (overrideText?: string) => {
    const content = (overrideText ?? draft).trim();
    if (!content) {
      setError('Type a question or phrase in English, Deutsch, or Tiếng Việt.');
      return;
    }

    setError('');
    const userTurn: ChatTurn = {
      id: `msg_u_${Date.now()}`,
      persona,
      role: 'user',
      content,
      createdAtMs: Date.now(),
    };

    const nextHistory = [...messages, userTurn];
    onAppendTurns(persona, [userTurn]);
    setDraft('');
    setSending(true);

    try {
      const replyText = await sendTutorChat({
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        persona,
        explanationLang,
      });

      const assistantTurn: ChatTurn = {
        id: `msg_a_${Date.now() + 1}`,
        persona,
        role: 'assistant',
        content: replyText,
        createdAtMs: Date.now(),
      };
      onAppendTurns(persona, [assistantTurn]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Tutor.');
    } finally {
      setSending(false);
    }
  };

  const handleSpeakTurn = async (turn: ChatTurn, lang: PracticeLang) => {
    setTtsBusyId(`${turn.id}-${lang}`);
    try {
      const plain = turn.content.replace(/[*_`#]/g, '').slice(0, 420);
      await playNativeSpeech(plain, lang, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'TTS playback failed.');
    } finally {
      setTtsBusyId(null);
    }
  };

  return (
    <section aria-label="Bilingual AI Tutor Chat" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <aside className="lg:col-span-4 space-y-5">
        <div className="bg-white border border-[#E2E7EE] rounded-xl p-5 space-y-3">
          <h2 className="font-display text-lg font-semibold text-[#111827]">
            Choose Your Tutor
          </h2>
          <div className="space-y-2">
            {PERSONAS.map((p) => {
              const selected = p.id === persona;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPersona(p.id);
                    setError('');
                  }}
                  aria-pressed={selected}
                  className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                    selected
                      ? 'border-[#0F172A] bg-[#F8FAFC]'
                      : 'border-[#E2E7EE] bg-white hover:border-[#94A3B8]'
                  }`}
                >
                  <p className={`font-display text-sm font-semibold ${p.accent}`}>{p.name}</p>
                  <p className="text-xs text-[#4B5563] mt-0.5">{p.role}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-[#E2E7EE] rounded-xl p-5 space-y-3">
          <h3 className="text-xs font-semibold text-[#64748B]">Suggested Starters</h3>
          <div className="space-y-2">
            {activePersona.starters.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                disabled={sending}
                onClick={() => handleSend(prompt)}
                className="w-full text-left text-xs text-[#374151] hover:text-[#111827] bg-[#F7F8FA] hover:bg-[#EFF2F7] p-3 rounded-lg transition-colors leading-relaxed"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </aside>

      <div className="lg:col-span-8 bg-white border border-[#E2E7EE] rounded-xl flex flex-col h-[620px] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E7EE] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#111827]">
              {activePersona.name} · {activePersona.role}
            </h2>
            <p className="text-xs text-[#64748B]">
              Multi-turn conversation memory active
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => onClearPersonaHistory(persona)}
              aria-label={`Clear chat history with ${activePersona.name}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#DC2626] rounded-md"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear Thread
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div className="max-w-[85%] bg-[#F7F8FA] border border-[#E2E7EE] rounded-xl p-4 space-y-1">
            <p className="text-xs font-semibold text-[#64748B]">{activePersona.name}</p>
            <p className="text-sm text-[#374151] leading-relaxed">{activePersona.intro}</p>
          </div>

          {messages.map((turn) => (
            <div
              key={turn.id}
              className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl p-4 space-y-2 ${
                  turn.role === 'user'
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F7F8FA] border border-[#E2E7EE] text-[#111827]'
                }`}
              >
                {turn.role === 'user' ? (
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">{turn.content}</p>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-[#64748B]">
                        {activePersona.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSpeakTurn(turn, 'de')}
                          disabled={ttsBusyId === `${turn.id}-de`}
                          aria-label="Listen to reply in German voice"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#B45309] hover:bg-[#FFFBEB] rounded"
                        >
                          <Volume2 className="w-3 h-3" aria-hidden="true" />
                          DE
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSpeakTurn(turn, 'en')}
                          disabled={ttsBusyId === `${turn.id}-en`}
                          aria-label="Listen to reply in English voice"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] rounded"
                        >
                          <Volume2 className="w-3 h-3" aria-hidden="true" />
                          EN
                        </button>
                      </div>
                    </div>
                    <MarkdownView content={turn.content} />
                  </>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>{activePersona.name} is composing a bilingual reply…</span>
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-4 border-t border-[#E2E7EE] bg-white space-y-2"
        >
          {error && (
            <p role="alert" className="text-xs text-[#B91C1C]">
              {error}
            </p>
          )}
          <div className="flex items-end gap-2.5">
            <label htmlFor="tutor-chat-input" className="sr-only">
              Message {activePersona.name}
            </label>
            <textarea
              id="tutor-chat-input"
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={`Ask ${activePersona.name} in English, Deutsch, or Tiếng Việt…`}
              className="flex-1 resize-none px-3.5 py-2.5 text-sm bg-[#F7F8FA] border border-[#E2E7EE] rounded-lg text-[#111827] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
            />
            <button
              type="submit"
              disabled={sending}
              aria-label="Send message to AI tutor"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 h-[44px]"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Send
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
