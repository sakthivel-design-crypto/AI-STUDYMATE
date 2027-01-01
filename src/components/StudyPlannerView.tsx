import React, { useEffect, useState } from 'react';
import { SectionScene } from './SectionScene';
import {
  CalendarClock,
  CheckCircle2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getTodayKey } from '../utils/gamification';
import { StudyTimetable } from './StudyTimetable';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const StudyPlannerView: React.FC = () => {
  const { planner, updatePlanner, assignments, pushNotification, notify } = useApp();

  // Schedule form
  const [dayOfWeek, setDayOfWeek] = useState(new Date().getDay());
  const [startTime, setStartTime] = useState('17:00');
  const [endTime, setEndTime] = useState('18:00');
  const [subject, setSubject] = useState('Physics');
  const [topic, setTopic] = useState('');

  // Goal form
  const [goalTitle, setGoalTitle] = useState('');
  const [goalMins, setGoalMins] = useState(45);

  // Exam form
  const [examTitle, setExamTitle] = useState('');
  const [examSubject, setExamSubject] = useState('Mathematics');
  const [examDate, setExamDate] = useState(() => {
    const d = new Date(Date.now() + 14 * 86400000);
    return d.toISOString().slice(0, 10);
  });

  // Pomodoro / Focus Timer
  const [timerMode, setTimerMode] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          const nextMode = timerMode === 'focus' ? 'break' : 'focus';
          setTimerMode(nextMode);
          notify(
            timerMode === 'focus'
              ? 'Focus session complete! Take a 5-minute break.'
              : 'Break finished! Ready for your next focus block.',
            'success'
          );
          pushNotification({
            kind: 'study',
            title: timerMode === 'focus' ? 'Take a short break!' : 'Ready to focus again',
            body: timerMode === 'focus' ? 'You completed a 25-minute study session.' : 'Start your next study sprint in Study Planner.',
            targetView: 'planner',
          });
          return nextMode === 'focus' ? 25 * 60 : 5 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, timerMode, notify, pushNotification]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  const addScheduleSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    await updatePlanner({
      ...planner,
      schedule: [
        ...planner.schedule,
        {
          id: `sch_${Date.now()}`,
          dayOfWeek,
          startTime,
          endTime,
          subject: subject.trim(),
          topic: topic.trim() || 'Study block',
          completed: false,
        },
      ],
    });
    setTopic('');
    notify('Added study session to timetable.', 'success');
  };

  const addGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    await updatePlanner({
      ...planner,
      goals: [
        ...planner.goals,
        {
          id: `goal_${Date.now()}`,
          title: goalTitle.trim(),
          targetMinutes: Math.max(5, Number(goalMins) || 30),
          completedMinutes: 0,
          done: false,
          dateKey: getTodayKey(),
        },
      ],
    });
    setGoalTitle('');
  };

  const addExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim()) return;
    await updatePlanner({
      ...planner,
      exams: [
        ...planner.exams,
        {
          id: `exam_${Date.now()}`,
          title: examTitle.trim(),
          subject: examSubject.trim() || 'General',
          examDate,
        },
      ].sort((a, b) => a.examDate.localeCompare(b.examDate)),
    });
    setExamTitle('');
  };

  const upcomingAssignments = assignments
    .filter((a) => a.status === 'published' && Date.parse(a.dueDate) >= Date.now())
    .slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="section-banner card-3d rounded-3xl p-5 sm:p-6">
        <SectionScene view="planner" />
        <h1 className="type-h1 font-display font-bold text-white">
          Study Planner &amp; Focus Timer
        </h1>
        <p className="mt-1 type-body text-white/85">
          Plan weekly study sessions, track daily goals, monitor exam countdowns, and stay sharp with timed breaks.
        </p>
      </div>

      {/* AI Study Timetable Generator (day-wise plan until exam) */}
      <StudyTimetable />

      {/* Focus Timer + Exam Countdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="card-theme card-3d lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col items-center text-center gap-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold theme-accent-text uppercase tracking-wider">
            <Timer className="w-4 h-4" aria-hidden="true" />
            {timerMode === 'focus' ? 'Focus Sprint (25 min)' : 'Short Break (5 min)'}
          </div>
          <p className="font-mono text-5xl font-bold tabular-nums text-slate-900 dark:text-white">
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl btn-theme px-5 text-xs font-semibold text-white"
            >
              {running ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
              {running ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(timerMode === 'focus' ? 25 * 60 : 5 * 60);
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                const next = timerMode === 'focus' ? 'break' : 'focus';
                setTimerMode(next);
                setSecondsLeft(next === 'focus' ? 25 * 60 : 5 * 60);
              }}
              className="min-h-[44px] rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 px-3 text-xs font-semibold theme-accent-text"
            >
              Switch to {timerMode === 'focus' ? 'Break' : 'Focus'}
            </button>
          </div>
        </section>

        <section className="card-theme card-3d lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#E63946]" aria-hidden="true" />
            Exam Countdowns &amp; Assignment Deadlines
          </h2>
          <form onSubmit={addExam} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              placeholder="Exam name"
              className="sm:col-span-2 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl btn-theme px-3 text-xs font-semibold text-white"
            >
              Add Exam
            </button>
          </form>

          <div className="space-y-2">
            {planner.exams.map((ex) => {
              const daysLeft = Math.ceil((Date.parse(`${ex.examDate}T00:00:00Z`) - Date.now()) / 86400000);
              return (
                <div
                  key={ex.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{ex.title}</p>
                    <p className="text-[11px] text-slate-500">{ex.examDate}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`font-mono font-bold ${daysLeft <= 7 ? 'text-[#E63946]' : 'theme-accent-text'}`}>
                      {daysLeft >= 0 ? `${daysLeft}d left` : 'Completed'}
                    </span>
                    <button
                      type="button"
                      onClick={() => updatePlanner({ ...planner, exams: planner.exams.filter((x) => x.id !== ex.id) })}
                      aria-label="Remove exam"
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:text-[#E63946]"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}

            {upcomingAssignments.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-800 px-3.5 py-2 text-xs"
              >
                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                  Assignment: {a.title}
                </span>
                <span className="text-[11px] font-mono text-slate-500 shrink-0">
                  Due {new Date(a.dueDate).toLocaleDateString()}
                </span>
              </div>
            ))}
            {planner.exams.length === 0 && upcomingAssignments.length === 0 && (
              <p className="text-xs text-slate-500 text-center py-3">
                Add upcoming exams above to track countdowns alongside your assignment deadlines.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Daily Goals + Weekly Timetable */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="card-theme card-3d lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">Daily Study Goals</h2>
          <form onSubmit={addGoal} className="flex gap-2">
            <input
              type="text"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="Goal (e.g. Revise Thermodynamics)"
              className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="number"
              min={5}
              max={240}
              value={goalMins}
              onChange={(e) => setGoalMins(Number(e.target.value))}
              aria-label="Target minutes"
              className="w-16 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-sm font-mono"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl btn-theme px-3 text-xs font-semibold text-white"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <ul className="space-y-2">
            {planner.goals.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No goals added yet.</p>
            ) : (
              planner.goals.map((g) => (
                <li
                  key={g.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 px-3 py-2.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() =>
                      updatePlanner({
                        ...planner,
                        goals: planner.goals.map((x) => (x.id === g.id ? { ...x, done: !x.done } : x)),
                      })
                    }
                    className="flex items-center gap-2 text-left min-w-0"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${g.done ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600'}`}
                      aria-hidden="true"
                    />
                    <span className={`truncate ${g.done ? 'line-through text-slate-400' : 'font-medium text-slate-800 dark:text-slate-100'}`}>
                      {g.title} ({g.targetMinutes}m)
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePlanner({ ...planner, goals: planner.goals.filter((x) => x.id !== g.id) })}
                    aria-label="Delete goal"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:text-[#E63946]"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))
            )}
          </ul>
        </section>

        <section className="card-theme card-3d lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">Weekly Timetable</h2>
          <form onSubmit={addScheduleSlot} className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <select
              aria-label="Day of week"
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(Number(e.target.value))}
              className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-sm"
            >
              {DAYS.map((d, idx) => (
                <option key={d} value={idx}>{d}</option>
              ))}
            </select>
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-sm" />
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-sm" />
            <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm" />
            <input type="text" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic" className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm" />
            <button type="submit" className="min-h-[44px] rounded-xl btn-theme text-xs font-semibold text-white">
              Add
            </button>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {planner.schedule.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No weekly study blocks scheduled yet.</p>
            ) : (
              planner.schedule
                .slice()
                .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
                .map((slot) => (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-[11px] font-bold theme-accent-text shrink-0">
                        {DAYS[slot.dayOfWeek]} {slot.startTime}–{slot.endTime}
                      </span>
                      <span className="truncate text-slate-800 dark:text-slate-100 font-medium">
                        {slot.subject}: {slot.topic}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => updatePlanner({ ...planner, schedule: planner.schedule.filter((x) => x.id !== slot.id) })}
                      aria-label="Remove schedule block"
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:text-[#E63946]"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
