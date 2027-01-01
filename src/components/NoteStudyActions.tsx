import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Layers, Loader2, Target, X, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { requestAiFlashcards, requestAiQuizQuestions } from '../services/aiClient';
import { InlineFormatted } from './FormattedProse';
import type { FlashcardSet, QuizQuestion } from '../types';
import {
  buildLocalFlashcardsFromText,
  buildLocalQuizFromText,
  guessSubject,
  hasEnoughStudyText,
  toFlashcardItems,
} from '../utils/noteStudy';

interface NoteStudyActionsProps {
  /** Title of the note / document the content came from. */
  title: string;
  /** Note content or document summary text to generate from. */
  text: string;
  sourceType?: FlashcardSet['sourceType'];
  sourceId?: string;
}

/**
 * One-click "Make Quiz" + "Make Flashcards" for a note/document summary.
 * AI generators are tried first; the grounded local builders in
 * utils/noteStudy guarantee both work offline / without an API key.
 * Flashcards are saved into the existing flashcard store and opened in
 * Flashcards Studio; the quiz plays in a modal (QuizView has no store
 * for custom question sets) and records XP via recordQuizCompletion.
 */
export const NoteStudyActions: React.FC<NoteStudyActionsProps> = ({
  title,
  text,
  sourceType = 'document',
  sourceId,
}) => {
  const { user, saveFlashcards, recordQuizCompletion, notify, setView } = useApp();
  const [busy, setBusy] = useState<'quiz' | 'flashcards' | null>(null);
  const [quiz, setQuiz] = useState<QuizQuestion[] | null>(null);
  const [quizSource, setQuizSource] = useState<'ai' | 'local'>('local');
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const recordedRef = useRef(false);
  const startedRef = useRef(0);

  useEffect(() => {
    if (!quiz) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuiz(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quiz]);

  const ensureText = (): boolean => {
    if (hasEnoughStudyText(text)) return true;
    notify('Add a little more content first — this note/summary is too short to build a quiz or flashcards.', 'warning');
    return false;
  };

  const makeFlashcards = async () => {
    if (busy || !ensureText()) return;
    setBusy('flashcards');
    try {
      let generated: Array<{ question: string; answer: string; hint?: string }> = [];
      let usedAi = false;
      try {
        generated = await requestAiFlashcards({ title, sourceText: text, count: 8 });
        usedAi = generated.length > 0;
      } catch {
        generated = [];
      }
      if (generated.length === 0) {
        generated = buildLocalFlashcardsFromText(title, text, 8);
      }
      const cards = toFlashcardItems(generated);
      if (cards.length === 0) {
        notify('Could not build flashcards from this content yet.', 'warning');
        return;
      }
      const now = new Date().toISOString();
      await saveFlashcards({
        id: `set_${Date.now()}`,
        ownerId: user?.uid || 'guest',
        title,
        sourceType,
        sourceId,
        cards,
        learnedCount: 0,
        revisionCount: 0,
        createdAt: now,
        updatedAt: now,
      });
      notify(
        usedAi
          ? `Created ${cards.length} AI flashcards from "${title}".`
          : `Created ${cards.length} flashcards from "${title}" (local builder — AI unavailable).`,
        'success',
      );
      setView('flashcards');
    } finally {
      setBusy(null);
    }
  };

  const makeQuiz = async () => {
    if (busy || !ensureText()) return;
    setBusy('quiz');
    try {
      const { subjectId, subjectName } = guessSubject(title, text);
      let questions: QuizQuestion[] = [];
      let usedAi = false;
      try {
        const aiQuestions = await requestAiQuizQuestions({
          subjectId,
          subjectName,
          topic: title,
          difficulty: 'beginner',
          count: 5,
          questionTypes: ['mcq', 'true_false'],
          documentExcerpt: text.slice(0, 12000),
        });
        questions = aiQuestions.filter(
          (q) => q.prompt?.trim() && q.correctAnswer?.trim() &&
            (q.type === 'true_false' || (q.options && q.options.length >= 2)),
        );
        usedAi = questions.length >= 3;
        if (!usedAi) questions = [];
      } catch {
        questions = [];
      }
      if (questions.length === 0) {
        questions = buildLocalQuizFromText(title, text, 5);
      }
      if (questions.length === 0) {
        notify('Could not build a quiz from this content yet — try a longer note/summary.', 'warning');
        return;
      }
      setQuiz(questions.slice(0, 5));
      setQuizSource(usedAi ? 'ai' : 'local');
      setIndex(0);
      setSelected(null);
      setChecked(false);
      setScore(0);
      setFinished(false);
      recordedRef.current = false;
      startedRef.current = Date.now();
    } finally {
      setBusy(null);
    }
  };

  const current = quiz?.[index] ?? null;
  const options = current
    ? current.options && current.options.length >= 2
      ? current.options
      : ['True', 'False']
    : [];
  const isCorrect = Boolean(
    current && selected &&
      selected.trim().toLowerCase() === current.correctAnswer.trim().toLowerCase(),
  );

  const nextButtonRef = useRef<HTMLButtonElement>(null);

  // Selecting an option never advances: Submit Answer reveals the
  // explanation and only then unlocks Next Question.
  const submitAnswer = () => {
    if (!current || !selected || checked) return;
    setChecked(true);
    if (isCorrect) setScore((s) => s + 1);
    window.requestAnimationFrame(() => nextButtonRef.current?.focus());
  };

  const nextQuestion = async () => {
    if (!quiz || !checked) return;
    if (index < quiz.length - 1) {
      setIndex(index + 1);
      setSelected(null);
      setChecked(false);
      return;
    }
    setFinished(true);
    if (!recordedRef.current) {
      recordedRef.current = true;
      const { subjectId, subjectName } = guessSubject(title, text);
      try {
        const res = await recordQuizCompletion({
          subjectId,
          subjectName,
          topic: title,
          difficulty: 'beginner',
          totalQuestions: quiz.length,
          correctCount: score,
          durationSeconds: Math.max(5, Math.round((Date.now() - startedRef.current) / 1000)),
          questionIds: quiz.map((q) => q.id),
        });
        if (res.xpAwarded > 0) notify(`Quiz complete — +${res.xpAwarded} XP earned!`, 'success');
      } catch {
        // XP recording is a bonus; the quiz result still stands.
      }
    }
  };

  const buttonClass =
    'min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color:var(--accent-soft)] px-3 text-xs font-bold theme-accent-text disabled:opacity-60 whitespace-nowrap cursor-pointer';

  return (
    <>
      <button type="button" onClick={makeQuiz} disabled={busy !== null} className={buttonClass}>
        {busy === 'quiz' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Target className="w-3.5 h-3.5" aria-hidden="true" />}
        {busy === 'quiz' ? 'Making quiz…' : 'Make Quiz'}
      </button>
      <button type="button" onClick={makeFlashcards} disabled={busy !== null} className={buttonClass}>
        {busy === 'flashcards' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Layers className="w-3.5 h-3.5" aria-hidden="true" />}
        {busy === 'flashcards' ? 'Making cards…' : 'Make Flashcards'}
      </button>

      {quiz && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-3"
          role="dialog"
          aria-modal="true"
          aria-label={`Quiz from ${title}`}
          onClick={() => setQuiz(null)}
        >
          <div
            className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display truncate text-base font-bold text-slate-900 dark:text-white">
                  Quiz: {title}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {quizSource === 'ai' ? 'AI-generated from your content' : 'Built locally from your content'} ·
                  {' '}{finished ? 'Result' : `Question ${index + 1} of ${quiz.length}`} · Score {score}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuiz(null)}
                aria-label="Close quiz"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {finished ? (
              <div className="space-y-4 text-center py-4">
                <p className="font-display text-4xl font-extrabold text-slate-900 dark:text-white">
                  {score}/{quiz.length}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {score === quiz.length
                    ? 'Perfect score — you have mastered this note!'
                    : score >= Math.ceil(quiz.length / 2)
                      ? 'Good work! Review the explanations and try once more.'
                      : 'Keep going — re-read the note, then retake the quiz.'}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={makeQuiz}
                    className="min-h-[44px] rounded-xl btn-theme px-5 text-sm font-bold text-white"
                  >
                    New Quiz
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuiz(null)}
                    className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-5 text-sm font-semibold"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : current ? (
              <div className="space-y-4">
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                  role="progressbar"
                  aria-label={`Question ${index + 1} of ${quiz.length}`}
                  aria-valuenow={index + 1}
                  aria-valuemin={1}
                  aria-valuemax={quiz.length}
                >
                  <div
                    className="h-full rounded-full bg-[color:var(--accent)] transition-all"
                    style={{ width: `${((index + (checked ? 1 : 0)) / quiz.length) * 100}%` }}
                  />
                </div>
                <p className="text-sm font-semibold leading-relaxed text-slate-900 dark:text-white">
                  {current.prompt}
                </p>
                <div className="space-y-2">
                  {options.map((option) => {
                    const isSelected = selected === option;
                    const isAnswer = option.trim().toLowerCase() === current.correctAnswer.trim().toLowerCase();
                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={checked}
                        onClick={() => setSelected(option)}
                        aria-pressed={isSelected}
                        className={`flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                          checked && isAnswer
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
                            : checked && isSelected
                              ? 'border-[#E63946] bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-100'
                              : isSelected
                                ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)] text-slate-900 dark:text-white'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span className="min-w-0">{option}</span>
                        {checked && isAnswer && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />}
                        {checked && isSelected && !isAnswer && <XCircle className="w-4 h-4 shrink-0 text-[#E63946]" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>

                {checked && (
                  <div
                    role="status"
                    className={`rounded-xl px-4 py-3 text-xs leading-relaxed ${
                      isCorrect
                        ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
                        : 'bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-100'
                    }`}
                  >
                    <b>{isCorrect ? 'Correct!' : `Correct answer: ${current.correctAnswer}`}</b>
                    {current.explanation && <span className="block mt-1"><InlineFormatted content={current.explanation} /></span>}
                  </div>
                )}

                {!checked && (
                  <p className="text-xs text-slate-500 dark:text-slate-400" role="status">
                    {selected
                      ? 'Press Submit Answer to check your answer — then Next Question unlocks.'
                      : 'Choose an answer, then press Submit Answer to continue.'}
                  </p>
                )}

                {checked ? (
                  <button
                    ref={nextButtonRef}
                    type="button"
                    onClick={nextQuestion}
                    className="min-h-[44px] w-full rounded-xl btn-theme px-5 text-sm font-bold text-white"
                  >
                    {index < quiz.length - 1 ? 'Next Question' : 'See Result'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={submitAnswer}
                    disabled={!selected}
                    className="min-h-[44px] w-full rounded-xl btn-theme px-5 text-sm font-bold text-white disabled:opacity-50 cursor-pointer disabled:cursor-default"
                  >
                    Submit Answer
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
};

export default NoteStudyActions;
