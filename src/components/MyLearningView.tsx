import React, { useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Layers,
  Play,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SUBJECTS } from '../data/subjects';
import { SubjectsView } from './SubjectsView';
import type { DifficultyLevel, LearningEnrollment } from '../types';

const LESSON_STEPS = [
  { id: 0, title: 'Concept Introduction', desc: 'Understand what this topic is about and why it matters.' },
  { id: 1, title: 'Simple Explanation', desc: 'Clear fundamentals without jargon.' },
  { id: 2, title: 'Worked Examples', desc: 'Apply the concept step-by-step to concrete cases.' },
  { id: 3, title: 'Practice Questions', desc: 'Test recall immediately using targeted questions.' },
  { id: 4, title: 'Revision Summary', desc: 'Consolidate key formulas, terms, and memory hooks.' },
  { id: 5, title: 'Quick Assessment', desc: 'Verify mastery with an adaptive scored quiz.' },
];

export const MyLearningView: React.FC = () => {
  const { user, enrollments, saveEnrollment, launchQuizPreset, setView } = useApp();
  const [tab, setTab] = useState<'paths' | 'catalog'>('paths');
  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [activeTopic, setActiveTopic] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState<number>(0);

  const uid = user?.uid || 'guest';

  const getEnrollment = (subjectId: string): LearningEnrollment | undefined =>
    enrollments.find((e) => e.subjectId === subjectId);

  const handleEnrollOrToggle = async (subjectId: string, patch?: Partial<LearningEnrollment>) => {
    const existing = getEnrollment(subjectId);
    const now = new Date().toISOString();
    const next: LearningEnrollment = existing
      ? { ...existing, ...patch, updatedAt: now }
      : {
          id: `enr_${subjectId}`,
          ownerId: uid,
          subjectId,
          level: 'beginner',
          bookmarked: false,
          completedTopics: [],
          createdAt: now,
          updatedAt: now,
          ...patch,
        };
    await saveEnrollment(next);
  };

  const toggleTopicCompleted = async (subjectId: string, topic: string) => {
    const existing = getEnrollment(subjectId);
    const done = existing?.completedTopics ?? [];
    const nextTopics = done.includes(topic) ? done.filter((t) => t !== topic) : [...done, topic];
    await handleEnrollOrToggle(subjectId, { completedTopics: nextTopics, lastTopic: topic });
  };

  const enrolledList = enrollments.filter((e) => true);
  const activeSubject = SUBJECTS.find((s) => s.id === activeSubjectId) ?? null;
  const activeEnrollment = activeSubject ? getEnrollment(activeSubject.id) : undefined;

  if (activeSubject && activeTopic) {
    const completed = activeEnrollment?.completedTopics.includes(activeTopic) ?? false;
    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        <button
          type="button"
          onClick={() => setActiveTopic(null)}
          className="text-xs font-semibold text-[#1875AD] dark:text-[#87CEEB] hover:underline"
        >
          ← Back to My Learning
        </button>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#1875AD] dark:text-[#87CEEB] uppercase tracking-wider">
                {activeSubject.name} · Structured Lesson
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
                {activeTopic}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => toggleTopicCompleted(activeSubject.id, activeTopic)}
              className={`self-start min-h-[38px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
                completed
                  ? 'bg-emerald-600 text-white'
                  : 'border border-[#B8E3F5] dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-[#DDF3FF]/60 dark:hover:bg-slate-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              {completed ? 'Topic Completed' : 'Mark Topic Complete'}
            </button>
          </div>

          {/* 6-Step Progress Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {LESSON_STEPS.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setActiveStep(st.id);
                  handleEnrollOrToggle(activeSubject.id, { lastTopic: activeTopic, lastStepIndex: st.id });
                }}
                className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  activeStep === st.id
                    ? 'border-[#1875AD] bg-[#DDF3FF]/70 dark:bg-[#87CEEB]/20 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-[#87CEEB]'
                }`}
              >
                <p className="text-[10px] font-mono font-bold text-[#1875AD] dark:text-[#87CEEB]">
                  Step {st.id + 1}
                </p>
                <p className="text-[11px] font-semibold mt-0.5 leading-tight">{st.title}</p>
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {LESSON_STEPS[activeStep].title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {LESSON_STEPS[activeStep].desc}
            </p>
            <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-line">
              {activeStep === 0 && `${activeSubject.description}\n\nFocus area: ${activeTopic}. Use the guided notes below and continue through practice and assessment.`}
              {activeStep === 1 && activeSubject.studyNotes}
              {activeStep === 2 &&
                (activeSubject.sampleFormulas && activeSubject.sampleFormulas.length > 0
                  ? `Key formulas & rules to apply in ${activeTopic}:\n${activeSubject.sampleFormulas.map((f) => `• ${f}`).join('\n')}`
                  : `Work through real-world applications of ${activeTopic}. Ask the AI Tutor for step-by-step worked problems tailored to your level.`)}
              {activeStep === 3 &&
                `Ready to practice ${activeTopic}? Launch a focused practice quiz or ask the AI Tutor to quiz you with hints first.`}
              {activeStep === 4 &&
                `Core revision checklist for ${activeTopic}:\n• Define the central concept in one sentence.\n• Recall the main rule or formula without looking.\n• Explain one common mistake to avoid.`}
              {activeStep === 5 &&
                `Take an assessment quiz on ${activeTopic} to record your mastery score and earn XP.`}
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setView('tutor')}
                className="min-h-[38px] inline-flex items-center gap-2 rounded-xl border border-[#B8E3F5] dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#1875AD] dark:text-[#87CEEB]" aria-hidden="true" />
                Ask AI Tutor About This Topic
              </button>
              <button
                type="button"
                onClick={() =>
                  launchQuizPreset({
                    subjectId: activeSubject.id,
                    topic: activeTopic,
                    difficulty: activeEnrollment?.level || 'beginner',
                  })
                }
                className="min-h-[38px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Start Topic Quiz
              </button>
              {activeStep < 5 && (
                <button
                  type="button"
                  onClick={() => setActiveStep((s) => s + 1)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Next Step
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            My Learning
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Enroll in subjects, follow 6-step structured lessons, bookmark favorites, and resume where you left off.
          </p>
        </div>
        <div className="flex gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setTab('paths')}
            className={`min-h-[36px] rounded-lg px-4 text-xs font-semibold transition-colors ${
              tab === 'paths' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Enrolled Paths ({enrolledList.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`min-h-[36px] rounded-lg px-4 text-xs font-semibold transition-colors ${
              tab === 'catalog' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Explore Subjects
          </button>
        </div>
      </div>

      {tab === 'catalog' ? (
        <SubjectsView />
      ) : (
        <div className="space-y-6">
          {/* Enrolled Cards */}
          {enrolledList.length > 0 && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {enrolledList.map((enr) => {
                const subj = SUBJECTS.find((s) => s.id === enr.subjectId);
                if (!subj) return null;
                const pct = subj.topics.length
                  ? Math.round((enr.completedTopics.length / subj.topics.length) * 100)
                  : 0;
                return (
                  <div
                    key={enr.id}
                    className="card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                          {subj.name}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {enr.completedTopics.length} / {subj.topics.length} topics completed ({pct}%)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleEnrollOrToggle(subj.id, { bookmarked: !enr.bookmarked })}
                        aria-label="Toggle bookmark"
                        className={`p-2 rounded-lg transition-colors ${
                          enr.bookmarked
                            ? 'text-[#E63946] bg-[#E63946]/10'
                            : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Bookmark className="w-4 h-4" fill={enr.bookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
                      </button>
                    </div>

                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full progress-sky rounded-full" style={{ width: `${pct}%` }} />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Difficulty level for ${subj.name}`}
                        value={enr.level}
                        onChange={(e) =>
                          handleEnrollOrToggle(subj.id, { level: e.target.value as DifficultyLevel })
                        }
                        className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                      >
                        <option value="beginner">Beginner</option>
                        <option value="intermediate">Intermediate</option>
                        <option value="advanced">Advanced</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSubjectId(subj.id);
                          setActiveTopic(enr.lastTopic || subj.topics[0]);
                          setActiveStep(enr.lastStepIndex ?? 0);
                        }}
                        className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        {enr.lastTopic ? 'Resume Lesson' : 'Start Learning'}
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {subj.topics.map((t) => {
                        const isDone = enr.completedTopics.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => {
                              setActiveSubjectId(subj.id);
                              setActiveTopic(t);
                              setActiveStep(0);
                            }}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                              isDone
                                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-[#87CEEB]'
                            }`}
                          >
                            {isDone ? '✓ ' : ''}
                            {t}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Quick Enroll Shelf */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#1875AD] dark:text-[#87CEEB]" aria-hidden="true" />
              Available Subjects to Enroll
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {SUBJECTS.filter((s) => !enrollments.some((e) => e.subjectId === s.id)).slice(0, 9).map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2 text-[#1875AD] dark:text-[#87CEEB]">
                      <BookOpen className="w-4 h-4" aria-hidden="true" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{s.name}</h3>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {s.description}
                    </p>
                    <p className="mt-2 text-[11px] text-slate-400">{s.topics.length} structured topics</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEnrollOrToggle(s.id)}
                    className="w-full min-h-[38px] rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Enroll in Path
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
