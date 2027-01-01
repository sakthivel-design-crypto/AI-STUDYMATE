import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SectionScene } from './SectionScene';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { SUBJECTS, getSubjectById } from '../data/subjects';
import { useApp } from '../context/AppContext';
import type {
  DifficultyLevel,
  QuestionType,
  QuizQuestion,
} from '../types';
import { evaluateAnswer, selectQuizQuestions, shuffleArray } from '../utils/quizEngine';
import { canAdvance, canSubmitAnswer } from '../utils/quizFlow';
import { requestAiQuizQuestions } from '../services/aiClient';
import { XP_PER_CORRECT } from '../utils/gamification';
import { FormattedProse, InlineFormatted } from './FormattedProse';

const ALL_TYPES: Array<{ id: QuestionType; label: string }> = [
  { id: 'mcq', label: 'Multiple Choice' },
  { id: 'true_false', label: 'True / False' },
  { id: 'fill_blank', label: 'Fill in the Blank' },
  { id: 'match', label: 'Match Following' },
  { id: 'short_answer', label: 'Short Answer' },
  { id: 'numerical', label: 'Numerical' },
];

export const QuizView: React.FC = () => {
  const {
    quizPreset,
    clearQuizPreset,
    seenQuestionIds,
    recordQuizCompletion,
    notify,
  } = useApp();

  const [stage, setStage] = useState<'setup' | 'active' | 'results'>('setup');
  const [subjectId, setSubjectId] = useState<string>('physics');
  const [topic, setTopic] = useState<string>('All Topics');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [count, setCount] = useState<number>(5);
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([
    'mcq',
    'true_false',
    'fill_blank',
    'match',
    'short_answer',
  ]);
  const [useAiFresh, setUseAiFresh] = useState(false);
  const [timedMode, setTimedMode] = useState(false);
  const [timeRemainingSec, setTimeRemainingSec] = useState(0);
  const [loading, setLoading] = useState(false);

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | Record<string, string>>>({});
  const [submittedIds, setSubmittedIds] = useState<Record<string, boolean>>({});
  const questionHeadingRef = useRef<HTMLHeadingElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [summaryResult, setSummaryResult] = useState<{
    correct: number;
    total: number;
    xp: number;
    duplicate: boolean;
  } | null>(null);

  useEffect(() => {
    if (quizPreset) {
      setSubjectId(quizPreset.subjectId);
      setTopic(quizPreset.topic || 'All Topics');
      if (quizPreset.difficulty) setDifficulty(quizPreset.difficulty);
      setStage('setup');
      clearQuizPreset();
    }
  }, [quizPreset, clearQuizPreset]);

  const activeSubject = useMemo(
    () => getSubjectById(subjectId) ?? SUBJECTS[0],
    [subjectId]
  );

  const toggleType = (t: QuestionType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(t)) {
        return prev.length > 1 ? prev.filter((x) => x !== t) : prev;
      }
      return [...prev, t];
    });
  };

  const startQuiz = async () => {
    setLoading(true);
    try {
      let chosen: QuizQuestion[] = [];
      if (useAiFresh) {
        try {
          chosen = await requestAiQuizQuestions({
            subjectId: activeSubject.id,
            subjectName: activeSubject.name,
            topic: topic === 'All Topics' ? activeSubject.topics[0] : topic,
            difficulty,
            count,
            questionTypes: selectedTypes,
          });
        } catch (err) {
          notify(
            err instanceof Error
              ? `${err.message} Using verified question bank instead.`
              : 'Using verified question bank.',
            'warning'
          );
        }
      }
      if (chosen.length < count) {
        const bankPicked = selectQuizQuestions({
          subjectId: activeSubject.id,
          topic,
          difficulty,
          count: count - chosen.length,
          questionTypes: selectedTypes,
          seenQuestionIds,
        });
        chosen = [...chosen, ...bankPicked];
      }
      // Deduplicate by prompt
      const deduped: QuizQuestion[] = [];
      const seenPrompts = new Set<string>();
      for (const q of chosen) {
        const norm = q.prompt.trim().toLowerCase();
        if (!seenPrompts.has(norm)) {
          seenPrompts.add(norm);
          deduped.push(q);
        }
      }
      setQuestions(deduped.slice(0, count));
      setCurrentIdx(0);
      setAnswers({});
      setSubmittedIds({});
      setSummaryResult(null);
      setStartedAt(Date.now());
      setTimeRemainingSec(timedMode ? count * 60 : 0);
      setStage('active');
    } finally {
      setLoading(false);
    }
  };

  const currentQuestion = questions[currentIdx];

  useEffect(() => {
    if (stage === 'active') questionHeadingRef.current?.focus();
  }, [stage, currentIdx]);

  const handleSubmitQuiz = async () => {
    const correct = questions.reduce(
      (sum, q) => sum + (evaluateAnswer(q, answers[q.id] ?? '') ? 1 : 0),
      0
    );
    const durationSeconds = Math.max(5, Math.round((Date.now() - startedAt) / 1000));
    const res = await recordQuizCompletion({
      subjectId: activeSubject.id,
      subjectName: activeSubject.name,
      topic: topic === 'All Topics' ? activeSubject.name : topic,
      difficulty,
      totalQuestions: questions.length,
      correctCount: correct,
      durationSeconds,
      questionIds: questions.map((q) => q.id),
    });
    setSummaryResult({
      correct,
      total: questions.length,
      xp: res.xpAwarded,
      duplicate: res.isDuplicateSet,
    });
    setStage('results');
  };

  useEffect(() => {
    if (stage !== 'active' || !timedMode || timeRemainingSec <= 0) return;
    const t = window.setInterval(() => {
      setTimeRemainingSec((prev) => {
        if (prev <= 1) {
          handleSubmitQuiz();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, timedMode]);

  const matchOptions = useMemo(() => {
    if (!currentQuestion || currentQuestion.type !== 'match' || !currentQuestion.matchPairs) {
      return [];
    }
    return shuffleArray(
      currentQuestion.matchPairs.map((p) => p.right),
      currentQuestion.id.length * 97
    );
  }, [currentQuestion]);

  if (stage === 'setup') {
    return (
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="section-banner card-3d rounded-3xl p-5 sm:p-6">
        <SectionScene view="quizzes" />
          <h1 className="type-h1 font-display font-bold text-white">
            Smart Quiz Studio
          </h1>
          <p className="mt-1.5 type-body text-white/85">
            Configure your practice session. Unseen questions are prioritized automatically to keep every attempt fresh.
          </p>
        </div>

        <div className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="quiz-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Subject
              </label>
              <select
                id="quiz-subject"
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setTopic('All Topics');
                }}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="quiz-topic" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Topic
              </label>
              <select
                id="quiz-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="All Topics">All Topics</option>
                {activeSubject.topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Difficulty level · +{XP_PER_CORRECT[difficulty]} XP per correct answer
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['beginner', 'intermediate', 'advanced', 'expert'] as DifficultyLevel[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  className={`min-h-[44px] rounded-xl border text-xs font-semibold capitalize transition-colors ${
                    difficulty === d
                      ? 'border-[color:var(--accent)] btn-theme text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="quiz-count" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Number of questions: <span className="font-mono tabular-nums">{count}</span>
            </label>
            <input
              id="quiz-count"
              type="range"
              min={3}
              max={10}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Question formats
            </p>
            <div className="flex flex-wrap gap-2">
              {ALL_TYPES.map((t) => {
                const active = selectedTypes.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleType(t.id)}
                    className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] theme-accent-text'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-700 dark:text-slate-300">
              Answer each question and press <strong>Submit Answer</strong> to see the explanation — only then can you move to the next question.
            </p>
            <label className="inline-flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={timedMode}
                onChange={(e) => setTimedMode(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
              Timed Mock Exam ({count} min)
            </label>
            <label className="inline-flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={useAiFresh}
                onChange={(e) => setUseAiFresh(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
              <Sparkles className="w-3.5 h-3.5 theme-accent-text" aria-hidden="true" />
              Generate fresh AI questions
            </label>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={startQuiz}
            className="w-full min-h-[48px] rounded-xl btn-theme text-white text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {loading ? 'Preparing unique questions…' : 'Start Quiz'}
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'active' && currentQuestion) {
    const progressPct = Math.round(((currentIdx + 1) / questions.length) * 100);
    const val = answers[currentQuestion.id];
    const isSubmitted = Boolean(submittedIds[currentQuestion.id]);
    const isCorrect = isSubmitted ? evaluateAnswer(currentQuestion, val ?? '') : false;
    const canSubmit = canSubmitAnswer(currentQuestion, val, isSubmitted);
    const isLast = currentIdx === questions.length - 1;
    const submitAnswer = () => {
      if (!canSubmit) return;
      setSubmittedIds((prev) => ({ ...prev, [currentQuestion.id]: true }));
      window.requestAnimationFrame(() => nextButtonRef.current?.focus());
    };
    const goNext = () => {
      if (!canAdvance(isSubmitted)) return;
      if (isLast) void handleSubmitQuiz();
      else setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
    };

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            <span>
              Question {currentIdx + 1} of {questions.length} · {currentQuestion.topic}
            </span>
            <span className="flex items-center gap-3">
              {timedMode && timeRemainingSec > 0 && (
                <span className={`font-mono font-bold ${timeRemainingSec <= 60 ? 'text-[#E63946]' : 'theme-accent-text'}`}>
                  {Math.floor(timeRemainingSec / 60)}:{String(timeRemainingSec % 60).padStart(2, '0')} left
                </span>
              )}
              <span className="capitalize">{currentQuestion.difficulty}</span>
            </span>
          </div>
          <div
            className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-label={`Question ${currentIdx + 1} of ${questions.length}`}
            aria-valuenow={currentIdx + 1}
            aria-valuemin={1}
            aria-valuemax={questions.length}
          >
            <div
              className="h-full progress-theme transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
          <p className="text-xs font-medium theme-accent-text">
            {ALL_TYPES.find((t) => t.id === currentQuestion.type)?.label}
          </p>
          <h2
            ref={questionHeadingRef}
            tabIndex={-1}
            className="font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white leading-snug focus:outline-none"
          >
            {currentQuestion.prompt}
          </h2>

          {/* MCQ & True/False */}
          {(currentQuestion.type === 'mcq' || currentQuestion.type === 'true_false') && (
            <div className="space-y-2.5" role="radiogroup" aria-label="Answer options">
              {(currentQuestion.options ?? ['True', 'False']).map((opt) => {
                const selected = val === opt;
                const isOptCorrect = opt === currentQuestion.correctAnswer;
                let style =
                  'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 hover:border-[color:var(--accent)]';
                if (isSubmitted) {
                  if (isOptCorrect) {
                    style = 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                  } else if (selected && !isOptCorrect) {
                    style = 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                  }
                } else if (selected) {
                  style = 'border-[color:var(--accent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] theme-accent-text dark:text-white/85';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={isSubmitted}
                    onClick={() => {
                      // Selecting an answer never advances or reveals feedback;
                      // the learner must press Submit Answer first.
                      if (isSubmitted) return;
                      setAnswers((prev) => ({ ...prev, [currentQuestion.id]: opt }));
                    }}
                    className={`w-full min-h-[48px] rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors disabled:cursor-default ${style}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          )}

          {/* Fill in the blank & Numerical */}
          {(currentQuestion.type === 'fill_blank' || currentQuestion.type === 'numerical') && (
            <div className="space-y-3">
              <label htmlFor="quiz-blank" className="sr-only">
                Type your answer
              </label>
              <input
                id="quiz-blank"
                type={currentQuestion.type === 'numerical' ? 'number' : 'text'}
                step={currentQuestion.type === 'numerical' ? 'any' : undefined}
                value={typeof val === 'string' ? val : ''}
                disabled={isSubmitted}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [currentQuestion.id]: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitAnswer();
                  }
                }}
                placeholder={currentQuestion.type === 'numerical' ? 'Enter numerical value…' : 'Type the missing term…'}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
              />
            </div>
          )}

          {/* Short Answer */}
          {currentQuestion.type === 'short_answer' && (
            <div className="space-y-3">
              <label htmlFor="quiz-short" className="sr-only">
                Write a short answer
              </label>
              <textarea
                id="quiz-short"
                rows={3}
                value={typeof val === 'string' ? val : ''}
                disabled={isSubmitted}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [currentQuestion.id]: e.target.value }))
                }
                placeholder="Write a concise explanation in your own words…"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
              />
            </div>
          )}

          {/* Match the following */}
          {currentQuestion.type === 'match' && currentQuestion.matchPairs && (
            <div className="space-y-3">
              {currentQuestion.matchPairs.map((pair) => {
                const mapVal = (typeof val === 'object' && val !== null ? val : {}) as Record<string, string>;
                return (
                  <div
                    key={pair.left}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center rounded-xl border border-slate-200 dark:border-slate-800 p-3"
                  >
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {pair.left}
                    </span>
                    <select
                      aria-label={`Match for ${pair.left}`}
                      disabled={isSubmitted}
                      value={mapVal[pair.left] || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [currentQuestion.id]: { ...mapVal, [pair.left]: e.target.value },
                        }))
                      }
                      className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="">Select match…</option>
                      {matchOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}

          {/* Feedback appears only after Submit Answer */}
          {isSubmitted && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border p-4 text-sm ${
                isCorrect
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {isCorrect ? (
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{isCorrect ? 'Correct!' : `Incorrect. Correct answer: ${currentQuestion.correctAnswer}`}</span>
              </div>
              <FormattedProse content={currentQuestion.explanation} compact className="mt-1.5 opacity-90" />
            </div>
          )}

          {!isSubmitted && (
            <p className="text-xs text-slate-500 dark:text-slate-400" role="status">
              {canSubmit
                ? 'Press Submit Answer to check your answer — then Next Question unlocks.'
                : currentQuestion.type === 'match'
                  ? 'Match every pair, then press Submit Answer to continue.'
                  : 'Choose or type your answer, then press Submit Answer to continue.'}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Previous
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canSubmit}
                onClick={submitAnswer}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl btn-theme px-5 py-2 text-sm font-semibold text-white disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                {isSubmitted ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Submitted
                  </>
                ) : (
                  'Submit Answer'
                )}
              </button>
              <button
                ref={nextButtonRef}
                type="button"
                disabled={!canAdvance(isSubmitted)}
                onClick={goNext}
                title={!isSubmitted ? 'Submit your answer first' : undefined}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold text-white disabled:opacity-40 cursor-pointer disabled:cursor-default ${
                  isLast ? 'bg-emerald-600 hover:bg-emerald-700' : 'btn-theme'
                }`}
              >
                {isLast ? 'See Results' : 'Next Question'}
                {!isLast && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 text-center">
        <p className="text-xs font-medium theme-accent-text">Quiz Complete</p>
        <h2 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
          {summaryResult?.correct ?? 0} / {summaryResult?.total ?? questions.length} Correct
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
          Accuracy:{' '}
          {summaryResult && summaryResult.total > 0
            ? Math.round((summaryResult.correct / summaryResult.total) * 100)
            : 0}
          % · Earned <span className="font-semibold text-emerald-600 dark:text-emerald-400">+{summaryResult?.xp ?? 0} XP</span>
        </p>
        {summaryResult?.duplicate && (
          <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
            This exact question set was already completed earlier — no duplicate XP was awarded.
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={startQuiz}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl btn-theme px-5 py-2 text-sm font-semibold text-white"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            New Quiz
          </button>
          <button
            type="button"
            onClick={() => setStage('setup')}
            className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2 text-sm font-semibold text-slate-800 dark:text-slate-100"
          >
            Change Settings
          </button>
        </div>
      </div>

      {/* Review List */}
      <div className="space-y-3">
        <h3 className="font-display text-sm font-semibold text-slate-700 dark:text-slate-300">
          Answer review
        </h3>
        {questions.map((q, i) => {
          const ok = evaluateAnswer(q, answers[q.id] ?? '');
          return (
            <div
              key={q.id}
              className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {i + 1}. {q.prompt}
                </p>
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {ok ? 'Correct' : 'Review'}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                <strong>Answer:</strong> <InlineFormatted content={q.correctAnswer} /> — <InlineFormatted content={q.explanation} />
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
