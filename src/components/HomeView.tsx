import React, { useMemo } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  FileUp,
  Layers,
  Settings,
  Trophy,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SUBJECT_CATEGORIES } from '../data/subjects';
import { buildPersonalizedRecommendations, getTodayKey } from '../utils/gamification';
import { PWAInstallBanner } from './PWAInstallBanner';

export const HomeView: React.FC = () => {
  const { setView, stats, attempts, dailyRecords, documents, launchQuizPreset } = useApp();
  const todayKey = getTodayKey();
  const dailyDone = dailyRecords.some((r) => r.dateKey === todayKey);

  const recs = useMemo(() => buildPersonalizedRecommendations(attempts), [attempts]);

  return (
    <div className="space-y-10">
      <PWAInstallBanner />

      {/* Hero Split — Balanced 2-Column */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mb-3">
            Universal Learning &amp; Knowledge Platform
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
            Study smarter from any document or subject.
          </h1>
          <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            Upload textbooks, research papers, or lecture notes for grounded summaries in English
            and Tamil, ask cited AI questions, practice adaptive quizzes, and build lasting mastery
            with real progress tracking.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setView('documents')}
              className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <FileUp className="w-4 h-4" aria-hidden="true" />
              Upload PDF Document
            </button>
            <button
              type="button"
              onClick={() => setView('subjects')}
              className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Explore Subjects
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 min-h-[260px] lg:min-h-[340px] bg-slate-200 dark:bg-slate-800">
          <img
            src="/src/assets/images/hero_study_workspace_1798216541823.jpg"
            alt="Bright modern architectural university study desk overlooking a calm library atrium"
            referrerPolicy="no-referrer"
            loading="eager"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/15 to-transparent" />
          <div className="absolute bottom-3.5 left-4 right-4 sm:bottom-5 sm:left-5 sm:right-5 text-white">
            <p className="text-[11px] sm:text-xs font-medium text-slate-200">
              {documents.length} document{documents.length === 1 ? '' : 's'} in library · {stats.quizzesCompleted} quiz{stats.quizzesCompleted === 1 ? '' : 'zes'} completed
            </p>
            <p className="mt-1 text-sm sm:text-base font-semibold leading-snug">
              Multi-format summaries, cited Q&amp;A, flashcards, and daily challenges
            </p>
          </div>
        </div>
      </section>

      {/* Full-width Real KPI Strip */}
      <section aria-label="Your learning snapshot" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total XP', value: stats.totalXp.toLocaleString(), meta: `Level ${stats.level} · ${stats.levelTitle}` },
          { label: 'Accuracy', value: `${stats.accuracy}%`, meta: `${stats.correctAnswers} of ${stats.questionsAttempted} correct` },
          { label: 'Learning Streak', value: `${stats.streak}d`, meta: dailyDone ? 'Today completed' : 'Ready for today' },
          { label: 'Cards Learned', value: `${stats.cardsLearned}`, meta: `${stats.unlockedBadges.length} of 12 badges earned` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
              {kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.meta}</p>
          </div>
        ))}
      </section>

      {/* Quick Tools Row (Secondary sections directly accessible on desktop) */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setView('daily')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-500/60 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <CalendarCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {dailyDone ? 'Completed' : 'Ready'}
            </span>
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Daily Challenge
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {dailyDone ? 'Come back tomorrow for a fresh set.' : 'Your Daily Knowledge Challenge is Ready!'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setView('flashcards')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-500/60 transition-colors flex flex-col justify-between gap-3"
        >
          <Layers className="w-5 h-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Flashcards
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Flip cards, shuffle decks, and generate sets from PDFs.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setView('leaderboard')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-500/60 transition-colors flex flex-col justify-between gap-3"
        >
          <Trophy className="w-5 h-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Leaderboard
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Optional privacy-safe rankings by XP, weekly score &amp; streak.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setView('profile')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-500/60 transition-colors flex flex-col justify-between gap-3"
        >
          <Settings className="w-5 h-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Profile &amp; Settings
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Theme, language, privacy, and app installation options.
            </p>
          </div>
        </button>
      </section>

      {/* Featured Subject Categories */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Explore Subjects
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Six academic disciplines with structured topics, notes, and adaptive quizzes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setView('subjects')}
            className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            View all subjects
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {SUBJECT_CATEGORIES.slice(0, 3).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setView('subjects')}
              className="group text-left rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500/60 transition-colors"
            >
              <div className="aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800">
                {cat.imageUrl && (
                  <img
                    src={cat.imageUrl}
                    alt={`${cat.name} conceptual illustration`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                )}
              </div>
              <div className="p-5">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {cat.name}
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {cat.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Personalized Learning Insights (real records only) */}
      {(recs.weakTopics.length > 0 || recs.strongTopics.length > 0) && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Recommended next practice
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Generated from your actual quiz attempts to focus your study time where it matters most.
          </p>
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {recs.weakTopics.slice(0, 2).map((t) => (
              <div
                key={`${t.subjectId}-${t.topic}`}
                className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4"
              >
                <div>
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    Needs practice · {t.subjectName}
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                    {t.topic}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    launchQuizPreset({
                      subjectId: t.subjectId,
                      topic: t.topic,
                      difficulty: t.recommendedDifficulty,
                    })
                  }
                  className="mt-3 self-start text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Practice {t.recommendedDifficulty} quiz
                </button>
              </div>
            ))}
            {recs.strongTopics.slice(0, 2).map((t) => (
              <div
                key={`${t.subjectId}-${t.topic}`}
                className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4"
              >
                <div>
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    Strong mastery · {t.subjectName}
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                    {t.topic}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    launchQuizPreset({
                      subjectId: t.subjectId,
                      topic: t.topic,
                      difficulty: t.recommendedDifficulty,
                    })
                  }
                  className="mt-3 self-start text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Try {t.recommendedDifficulty} challenge
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
