import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Plus,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  MILESTONE_STORAGE_KEY,
  daysLeftLabel,
  daysUntilExam,
  milestoneCheckKey,
  milestoneProgress,
  milestonesFor,
  parseMilestoneChecks,
  pruneMilestoneChecks,
  sortExams,
  urgencyFor,
  validateExamInput,
  type ExamUrgency,
  type MilestoneChecks,
} from '../utils/examCountdown';
import { addDaysKey, toDateKey } from '../utils/studyTimetable';

const URGENCY_STYLES: Record<ExamUrgency, { badge: string; ring: string }> = {
  past: {
    badge: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
    ring: 'border-slate-200 dark:border-slate-800',
  },
  today: {
    badge: 'bg-[#E63946] text-white',
    ring: 'border-[#E63946]/60',
  },
  critical: {
    badge: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
    ring: 'border-rose-300 dark:border-rose-800/60',
  },
  soon: {
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
    ring: 'border-amber-300 dark:border-amber-800/60',
  },
  near: {
    badge: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
    ring: 'border-sky-200 dark:border-sky-800/60',
  },
  calm: {
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
    ring: 'border-emerald-200 dark:border-emerald-800/60',
  },
};

const inputClass =
  'w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100';

/**
 * Exam Countdown + auto Revision Plan (7/3/1-day milestones).
 * Exams are stored in the shared Study Planner store (planner.exams) so
 * Dashboard and Planner stay in sync; milestone check-offs persist in
 * localStorage.
 */
export const ExamCountdown: React.FC = () => {
  const { planner, updatePlanner, notify, setView } = useApp();
  const today = toDateKey(new Date());
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState(addDaysKey(today, 14));
  const [error, setError] = useState('');
  const [checks, setChecks] = useState<MilestoneChecks>(() => {
    try {
      return parseMilestoneChecks(window.localStorage.getItem(MILESTONE_STORAGE_KEY));
    } catch {
      return {};
    }
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const exams = useMemo(() => sortExams(planner.exams), [planner.exams]);

  // Keep stored check-offs tidy when exams are deleted elsewhere.
  useEffect(() => {
    setChecks((prev) => {
      const pruned = pruneMilestoneChecks(prev, planner.exams);
      return Object.keys(pruned).length === Object.keys(prev).length ? prev : pruned;
    });
  }, [planner.exams]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MILESTONE_STORAGE_KEY, JSON.stringify(checks));
    } catch {
      // Check-offs simply won't persist on this device.
    }
  }, [checks]);

  const addExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateExamInput({ subject, examDate });
    if (validation) {
      setError(validation);
      return;
    }
    setError('');
    const exam = {
      id: `exam_${Date.now()}`,
      title: title.trim() || `${subject.trim()} Exam`,
      subject: subject.trim(),
      examDate,
    };
    await updatePlanner({
      ...planner,
      exams: sortExams([...planner.exams, exam]),
    });
    setSubject('');
    setTitle('');
    setExpandedId(exam.id);
    notify(`Countdown started for ${exam.subject} — revision plan is ready below.`, 'success');
  };

  const deleteExam = async (examId: string) => {
    await updatePlanner({ ...planner, exams: planner.exams.filter((x) => x.id !== examId) });
    notify('Exam removed from countdown.', 'info');
  };

  const toggleMilestone = (examId: string, milestoneKey: string) => {
    const key = milestoneCheckKey(examId, milestoneKey);
    setChecks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section
      aria-label="Exam countdown and revision plan"
      className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#E63946]" aria-hidden="true" />
            Exam Countdown &amp; Revision Plan
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Add an exam and get automatic 7 / 3 / 1-day revision milestones to tick off.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setView('planner')}
          className="min-h-[44px] rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] px-3.5 text-xs font-semibold theme-accent-text"
        >
          Open Study Planner &amp; Timetable
        </button>
      </div>

      <form onSubmit={addExam} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject (e.g. Mathematics)"
          aria-label="Exam subject"
          className={inputClass}
        />
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Exam name (optional)"
          aria-label="Exam name (optional)"
          className={inputClass}
        />
        <input
          type="date"
          value={examDate}
          onChange={(e) => setExamDate(e.target.value)}
          aria-label="Exam date"
          className={inputClass}
        />
        <button
          type="submit"
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl btn-theme px-3 text-xs font-bold text-white"
        >
          <Plus className="w-4 h-4" aria-hidden="true" /> Add Exam
        </button>
      </form>
      {error && (
        <p role="alert" className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
          {error}
        </p>
      )}

      {exams.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No exams yet. Add your next exam above — your countdown and revision plan will appear here
          and in the Study Planner.
        </p>
      ) : (
        <ul className="space-y-3">
          {exams.map((exam, idx) => {
            const daysLeft = daysUntilExam(exam.examDate, today);
            const urgency = urgencyFor(daysLeft);
            const styles = URGENCY_STYLES[urgency];
            const progress = milestoneProgress(exam, checks);
            const expanded = expandedId === exam.id || (expandedId === null && idx === 0 && daysLeft >= 0);
            return (
              <li key={exam.id} className={`rounded-2xl border bg-slate-50/70 dark:bg-slate-950/50 p-4 ${styles.ring}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {exam.title}
                      {exam.subject && exam.title !== exam.subject && (
                        <span className="ml-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{exam.subject}</span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {exam.examDate} · Revision {progress.done}/{progress.total} done
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${styles.badge}`}>
                      {daysLeftLabel(daysLeft)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? '' : exam.id)}
                      aria-expanded={expanded}
                      aria-label={expanded ? 'Hide revision plan' : 'Show revision plan'}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      {expanded ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteExam(exam.id)}
                      aria-label={`Delete ${exam.title}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:text-[#E63946]"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div
                  className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                  role="progressbar"
                  aria-valuenow={progress.done}
                  aria-valuemax={progress.total}
                  aria-label={`Revision progress for ${exam.title}`}
                >
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
                  />
                </div>

                {expanded && (
                  <ul className="mt-3 space-y-1.5">
                    {milestonesFor(exam).map((milestone) => {
                      const key = milestoneCheckKey(exam.id, milestone.key);
                      const done = Boolean(checks[key]);
                      const due = daysUntilExam(milestone.date, today);
                      return (
                        <li key={milestone.key}>
                          <button
                            type="button"
                            onClick={() => toggleMilestone(exam.id, milestone.key)}
                            aria-pressed={done}
                            className="flex w-full min-h-[44px] items-start gap-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-left"
                          >
                            {done ? (
                              <CheckCircle2 className="mt-0.5 w-5 h-5 shrink-0 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Circle className="mt-0.5 w-5 h-5 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden="true" />
                            )}
                            <span className="min-w-0 flex-1">
                              <span className={`block text-xs font-bold ${done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                                {milestone.label}
                              </span>
                              <span className="block text-[11px] text-slate-500 dark:text-slate-400">{milestone.detail}</span>
                            </span>
                            <span
                              className={`shrink-0 text-[10px] font-bold ${
                                done
                                  ? 'text-emerald-600'
                                  : due < 0
                                    ? 'text-[#E63946]'
                                    : due === 0
                                      ? 'text-amber-600 dark:text-amber-300'
                                      : 'text-slate-400'
                              }`}
                            >
                              {milestone.date}
                              {!done && due < 0 ? ' · overdue' : !done && due === 0 ? ' · today' : ''}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default ExamCountdown;
