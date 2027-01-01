import React, { useMemo, useState } from 'react';
import { SectionScene } from './SectionScene';
import { ArrowRight, BookOpen, Layers, Search, X, Zap } from 'lucide-react';
import { SUBJECT_CATEGORIES, SUBJECTS } from '../data/subjects';
import type { SubjectInfo } from '../types';
import { useApp } from '../context/AppContext';

export const SubjectsView: React.FC = () => {
  const { attempts, launchQuizPreset, setView } = useApp();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [activeSubject, setActiveSubject] = useState<SubjectInfo | null>(null);

  const masteryBySubject = useMemo(() => {
    const map = new Map<string, { attempts: number; correct: number; total: number }>();
    for (const a of attempts) {
      const prev = map.get(a.subjectId) ?? { attempts: 0, correct: 0, total: 0 };
      map.set(a.subjectId, {
        attempts: prev.attempts + 1,
        correct: prev.correct + a.correctCount,
        total: prev.total + a.totalQuestions,
      });
    }
    return map;
  }, [attempts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SUBJECTS.filter((s) => {
      if (selectedCategory !== 'all' && s.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.topics.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [selectedCategory, search]);

  return (
    <div className="space-y-8">
      <div className="section-banner card-3d rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <SectionScene view="subjects" />
        <div>
          <h1 className="type-h1 font-display font-bold text-white">
            Explore Subjects
          </h1>
          <p className="mt-1.5 type-body text-white/85">
            {SUBJECTS.length} subjects across {SUBJECT_CATEGORIES.length} core academic disciplines.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <label htmlFor="subject-search" className="sr-only">
            Search subjects or topics
          </label>
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            id="subject-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subjects or topics…"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
          />
        </div>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-200/60 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`min-h-[44px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            selectedCategory === 'all'
              ? 'btn-theme text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          All ({SUBJECTS.length})
        </button>
        {SUBJECT_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.id)}
            className={`min-h-[44px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === cat.id
                ? 'btn-theme text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Subject Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((subj) => {
          const cat = SUBJECT_CATEGORIES.find((c) => c.id === subj.categoryId);
          const m = masteryBySubject.get(subj.id);
          const pct = m && m.total > 0 ? Math.round((m.correct / m.total) * 100) : null;
          return (
            <button
              key={subj.id}
              type="button"
              onClick={() => setActiveSubject(subj)}
              className="card-theme card-3d text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-[color:var(--accent)] transition-colors flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {cat?.name} · {subj.topics.length} topics
                </p>
                <h2 className="font-display mt-1.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {subj.name}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                  {subj.description}
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {pct !== null ? `${pct}% mastery (${m?.attempts} quizzes)` : 'Not attempted yet'}
                  </span>
                  <ArrowRight className="w-4 h-4 theme-accent-text" aria-hidden="true" />
                </div>
                {pct !== null && (
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full progress-theme rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Subject Detail Modal */}
      {activeSubject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeSubject.name}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
          onClick={() => setActiveSubject(null)}
        >
          <div
            className="card-theme relative w-full max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-2xl space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveSubject(null)}
              aria-label="Close subject details"
              className="absolute right-4 top-4 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-100"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>

            <div>
              <p className="text-xs font-medium theme-accent-text">
                {SUBJECT_CATEGORIES.find((c) => c.id === activeSubject.categoryId)?.name}
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white pr-8">
                {activeSubject.name}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeSubject.description}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                <BookOpen className="w-4 h-4 theme-accent-text" aria-hidden="true" />
                <span>Core Learning Summary</span>
              </div>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {activeSubject.studyNotes}
              </p>
              {activeSubject.sampleFormulas && activeSubject.sampleFormulas.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-3">
                  {activeSubject.sampleFormulas.map((f) => (
                    <code
                      key={f}
                      className="card-theme card-3d font-mono text-sm theme-accent-text bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1 rounded-lg"
                    >
                      {f}
                    </code>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="font-display text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                Practice by topic
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeSubject.topics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => {
                      launchQuizPreset({ subjectId: activeSubject.id, topic });
                      setActiveSubject(null);
                    }}
                    className="min-h-[44px] flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2.5 text-left text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-[color:var(--accent)] transition-colors"
                  >
                    <span className="truncate">{topic}</span>
                    <span className="text-xs theme-accent-text shrink-0 ml-2">Quiz</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  launchQuizPreset({ subjectId: activeSubject.id, topic: 'All Topics' });
                  setActiveSubject(null);
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl btn-theme px-5 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                <Zap className="w-4 h-4" aria-hidden="true" />
                Start Smart Quiz
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSubject(null);
                  setView('flashcards');
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Layers className="w-4 h-4" aria-hidden="true" />
                Study Flashcards
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
