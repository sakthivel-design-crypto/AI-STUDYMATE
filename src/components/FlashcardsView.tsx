import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  RotateCw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SUBJECTS } from '../data/subjects';
import type { FlashcardItem, FlashcardSet } from '../types';
import { shuffleArray } from '../utils/quizEngine';
import { requestAiFlashcards } from '../services/aiClient';
import { computeNextReview, isCardDueForReview, type ReviewRating } from '../utils/evaluationEngine';

function buildLocalCardsFromText(title: string, text: string): FlashcardItem[] {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 30);
  if (sentences.length === 0) {
    return [
      { id: 'fc_0', question: `Key focus of ${title}`, answer: text.slice(0, 220), status: 'new' },
    ];
  }
  return sentences.slice(0, 8).map((s, idx) => ({
    id: `fc_${Date.now()}_${idx}`,
    question: `Explain concept ${idx + 1} from ${title}`,
    answer: s,
    status: 'new',
  }));
}

export const FlashcardsView: React.FC = () => {
  const { documents, youtubeItems, flashcardSets, saveFlashcards, notify, user } = useApp();
  const [selectedSetId, setSelectedSetId] = useState<string | null>(flashcardSets[0]?.id ?? null);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [sourceType, setSourceType] = useState<'subject' | 'document' | 'youtube'>('subject');
  const [subjectId, setSubjectId] = useState('data_analytics');
  const [docId, setDocId] = useState(documents[0]?.id ?? '');
  const [ytId, setYtId] = useState(youtubeItems[0]?.id ?? '');
  const [generating, setGenerating] = useState(false);

  const activeSet =
    flashcardSets.find((s) => s.id === selectedSetId) ?? flashcardSets[0] ?? null;
  const currentCard = activeSet?.cards[cardIndex] ?? null;
  const dueCount = activeSet ? activeSet.cards.filter((c) => isCardDueForReview(c)).length : 0;

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      let title = '';
      let sourceText = '';
      let sourceRef = '';
      if (sourceType === 'document' && documents.length > 0) {
        const doc = documents.find((d) => d.id === docId) ?? documents[0];
        title = doc.fileName.replace(/\.[^.]+$/, '');
        sourceText = doc.chunks.map((c) => c.text).join('\n').slice(0, 14000);
        sourceRef = doc.id;
      } else if (sourceType === 'youtube' && youtubeItems.length > 0) {
        const yt = youtubeItems.find((y) => y.id === ytId) ?? youtubeItems[0];
        title = yt.title;
        sourceText = yt.fullText.slice(0, 14000);
        sourceRef = yt.id;
      } else {
        const subj = SUBJECTS.find((s) => s.id === subjectId) ?? SUBJECTS[0];
        title = subj.name;
        sourceText = `${subj.name}: ${subj.description}\nTopics: ${subj.topics.join(', ')}\n${subj.studyNotes}`;
        sourceRef = subj.id;
      }

      let cards: FlashcardItem[] = [];
      try {
        const generated = await requestAiFlashcards({ title, sourceText, count: 6 });
        cards = generated.map((g, i) => ({
          id: `fc_${Date.now()}_${i}`,
          question: g.question,
          answer: g.answer,
          hint: g.hint,
          status: 'new',
        }));
      } catch {
        cards = buildLocalCardsFromText(title, sourceText);
        notify('Created study cards directly from source text (offline fallback).', 'info');
      }

      const newSet: FlashcardSet = {
        id: `set_${Date.now()}`,
        ownerId: user?.uid || 'guest',
        title,
        sourceType,
        sourceId: sourceRef,
        cards,
        learnedCount: 0,
        revisionCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await saveFlashcards(newSet);
      setSelectedSetId(newSet.id);
      setCardIndex(0);
      setFlipped(false);
    } finally {
      setGenerating(false);
    }
  };

  const rateCard = async (rating: ReviewRating) => {
    if (!activeSet || !currentCard) return;
    const updatedCard = computeNextReview(currentCard, rating);
    const nextCards = activeSet.cards.map((c, idx) =>
      idx === cardIndex ? updatedCard : c
    );
    await saveFlashcards({ ...activeSet, cards: nextCards });
    setFlipped(false);
    if (cardIndex < activeSet.cards.length - 1) {
      setCardIndex(cardIndex + 1);
    }
    notify(
      updatedCard.intervalDays && updatedCard.intervalDays > 0
        ? `Scheduled next review in ${updatedCard.intervalDays} day${updatedCard.intervalDays === 1 ? '' : 's'}.`
        : 'Queued for immediate review.',
      'info'
    );
  };

  const handleShuffle = async () => {
    if (!activeSet) return;
    const shuffled = shuffleArray(activeSet.cards);
    await saveFlashcards({ ...activeSet, cards: shuffled });
    setCardIndex(0);
    setFlipped(false);
    notify('Deck shuffled.', 'info');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Flashcards Studio
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Generate interactive Q&amp;A flip cards from any subject or uploaded PDF and track mastery.
        </p>
      </div>

      {/* Generator Bar */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col md:flex-row md:items-end gap-4">
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="fc-source-type" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Source
            </label>
            <select
              id="fc-source-type"
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as 'subject' | 'document' | 'youtube')}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="subject">Subject</option>
              <option value="document" disabled={documents.length === 0}>
                Uploaded Document ({documents.length})
              </option>
              <option value="youtube" disabled={youtubeItems.length === 0}>
                YouTube Video ({youtubeItems.length})
              </option>
            </select>
          </div>
          <div>
            <label htmlFor="fc-source-item" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {sourceType === 'document' ? 'Choose document' : sourceType === 'youtube' ? 'Choose video' : 'Choose subject'}
            </label>
            {sourceType === 'document' && documents.length > 0 ? (
              <select
                id="fc-source-item"
                value={docId || documents[0].id}
                onChange={(e) => setDocId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fileName}
                  </option>
                ))}
              </select>
            ) : sourceType === 'youtube' && youtubeItems.length > 0 ? (
              <select
                id="fc-source-item"
                value={ytId || youtubeItems[0].id}
                onChange={(e) => setYtId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                {youtubeItems.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.title}
                  </option>
                ))}
              </select>
            ) : (
              <select
                id="fc-source-item"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGenerate}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          {generating ? 'Generating…' : 'Create Flashcard Set'}
        </button>
      </section>

      {activeSet && currentCard ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Saved Decks */}
          <aside className="lg:col-span-4 space-y-2.5">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
              Saved sets ({flashcardSets.length})
            </h2>
            {flashcardSets.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelectedSetId(s.id);
                  setCardIndex(0);
                  setFlipped(false);
                }}
                className={`w-full text-left rounded-2xl border p-4 transition-colors ${
                  activeSet.id === s.id
                    ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {s.title}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {s.cards.length} cards · {s.learnedCount} learned · {s.revisionCount} to revise
                </p>
              </button>
            ))}
          </aside>

          {/* Interactive 3D Flip Card */}
          <div className="lg:col-span-8 space-y-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                Card {cardIndex + 1} of {activeSet.cards.length} · Due today: <strong>{dueCount}</strong>
                {currentCard.intervalDays ? ` · Interval ${currentCard.intervalDays}d` : ''}
              </span>
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1.5 font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                Shuffle
              </button>
            </div>

            <div className="perspective-1000">
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                aria-label={flipped ? 'Show question' : 'Flip card to reveal answer'}
                className={`relative w-full min-h-[260px] sm:min-h-[300px] preserve-3d transition-transform duration-500 rounded-2xl ${
                  flipped ? 'rotate-y-180' : ''
                }`}
              >
                {/* Front */}
                <div className="absolute inset-0 backface-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex flex-col items-center justify-center text-center">
                  <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mb-3">
                    Question · Tap to flip
                  </p>
                  <p className="font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white leading-snug">
                    {currentCard.question}
                  </p>
                  {currentCard.hint && (
                    <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                      Hint: {currentCard.hint}
                    </p>
                  )}
                </div>

                {/* Back */}
                <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl border border-white/40 bg-gradient-to-br from-[#2794CE] via-[#1875AD] to-[#125E8C] text-white p-8 flex flex-col items-center justify-center text-center shadow-[0_22px_48px_-14px_rgba(24,117,173,0.5)]">
                  <p className="text-xs font-medium text-blue-100 mb-3">Answer</p>
                  <p className="text-base sm:text-lg font-medium leading-relaxed">
                    {currentCard.answer}
                  </p>
                </div>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={cardIndex === 0}
                  onClick={() => {
                    setCardIndex((i) => Math.max(0, i - 1));
                    setFlipped(false);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-40"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={cardIndex >= activeSet.cards.length - 1}
                  onClick={() => {
                    setCardIndex((i) => Math.min(activeSet.cards.length - 1, i + 1));
                    setFlipped(false);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-40"
                >
                  Next
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => rateCard('again')}
                  className="min-h-[40px] rounded-xl border border-[#E63946]/40 bg-[#E63946]/10 px-3 text-xs font-semibold text-[#E63946]"
                >
                  Again
                </button>
                <button
                  type="button"
                  onClick={() => rateCard('hard')}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 px-3 text-xs font-semibold text-amber-800 dark:text-amber-300"
                >
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Hard
                </button>
                <button
                  type="button"
                  onClick={() => rateCard('good')}
                  className="min-h-[40px] rounded-xl bg-[#1875AD] px-3.5 text-xs font-semibold text-white hover:bg-[#125E8C]"
                >
                  Good
                </button>
                <button
                  type="button"
                  onClick={() => rateCard('easy')}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Easy
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No flashcard sets yet
          </p>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Choose a subject or uploaded PDF above and click &ldquo;Create Flashcard Set&rdquo;.
          </p>
        </div>
      )}
    </div>
  );
};
