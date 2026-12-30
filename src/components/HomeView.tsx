import React from 'react';
import { ArrowRight, FileUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getTodayKey } from '../utils/gamification';
import { PWAInstallBanner } from './PWAInstallBanner';
import heroGlassStudy from '../assets/images/hero_3d_glass_study_1798620426013.jpg';

export const HomeView: React.FC = () => {
  const { setView, stats, dailyRecords, documents } = useApp();
  const todayKey = getTodayKey();
  const dailyDone = dailyRecords.some((r) => r.dateKey === todayKey);

  return (
    <div className="space-y-8 sm:space-y-10">
      <PWAInstallBanner />

      {/* Welcome Hero Section — Balanced 2-Column */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0D78AD] dark:text-[#75CFF0] mb-3">
            Universal Learning &amp; Knowledge Platform
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#123B56] dark:text-white leading-[1.08]">
            Study smarter from any document or subject.
          </h1>
          <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            Upload documents for clear AI explanations and summaries, explore subjects, and practice
            interactive quizzes with real progress tracking.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setView('documents')}
              className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="w-4 h-4" aria-hidden="true" />
              Upload PDF Document
            </button>
            <button
              type="button"
              onClick={() => setView('subjects')}
              className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/90 dark:bg-slate-900 px-5 py-2.5 text-sm font-semibold text-[#123B56] dark:text-slate-100 hover:bg-[#DFF5FF]/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore Subjects
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 relative">
          <div
            aria-hidden="true"
            className="hidden lg:block absolute -inset-2 rounded-[26px] bg-gradient-to-br from-[#75CFF0]/30 via-[#DFF5FF]/20 to-white/40 dark:from-[#75CFF0]/15 dark:via-[#0D78AD]/10 dark:to-transparent blur-md -z-10"
          />
          <div className="float-gentle relative rounded-2xl overflow-hidden border border-white/90 dark:border-[#75CFF0]/30 sm:min-h-[320px] lg:min-h-[350px] h-full flex flex-col bg-[#EDF7FE] dark:bg-[#10263D] shadow-[0_22px_50px_-18px_rgba(18,59,86,0.22)]">
            <div className="relative aspect-[4/3] sm:aspect-auto sm:flex-1 w-full overflow-hidden">
              <img
                src={heroGlassStudy}
                alt="Floating 3D frosted-glass textbook, graduation cap, document sheets, and AI sphere"
                referrerPolicy="no-referrer"
                loading="eager"
                className="w-full h-full object-cover object-center dark:brightness-[0.84] dark:contrast-[1.06] dark:saturate-[1.12] transition-all duration-300"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none hidden dark:block absolute inset-0 bg-gradient-to-tr from-[#0B1B2E]/35 via-transparent to-[#0D78AD]/20"
              />
            </div>
            <div className="sm:absolute sm:inset-x-4 sm:bottom-4 sm:rounded-xl border-t sm:border border-white/85 dark:border-[#75CFF0]/25 bg-white/85 sm:bg-white/80 dark:bg-[#0B1B2E]/88 sm:dark:bg-[#0B1B2E]/80 backdrop-blur-md px-4 py-3 sm:shadow-[0_10px_28px_-10px_rgba(18,59,86,0.18)]">
              <p className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-[#B7E8F8]">
                {documents.length} document{documents.length === 1 ? '' : 's'} in library · {stats.quizzesCompleted} quiz{stats.quizzesCompleted === 1 ? '' : 'zes'} completed
              </p>
              <p className="mt-0.5 text-sm sm:text-base font-semibold leading-snug text-[#123B56] dark:text-white">
                Multi-format summaries, cited Q&amp;A, flashcards, and daily challenges
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Real Learning Statistics — 4 KPI Cards Only */}
      <section aria-label="Your learning snapshot" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total XP', value: stats.totalXp.toLocaleString(), meta: `Level ${stats.level} · ${stats.levelTitle}` },
          { label: 'Accuracy', value: `${stats.accuracy}%`, meta: `${stats.correctAnswers} of ${stats.questionsAttempted} correct` },
          { label: 'Learning Streak', value: `${stats.streak}d`, meta: dailyDone ? 'Today completed' : 'Ready for today' },
          { label: 'Cards Learned', value: `${stats.cardsLearned}`, meta: `${stats.unlockedBadges.length} of 12 badges earned` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="card-3d rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#123B56] dark:text-white">
              {kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.meta}</p>
          </div>
        ))}
      </section>
    </div>
  );
};
