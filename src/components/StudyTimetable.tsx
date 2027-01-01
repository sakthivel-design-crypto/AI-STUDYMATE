import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  Coffee,
  Download,
  FileSpreadsheet,
  Loader2,
  Printer,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FormattedProse } from './FormattedProse';
import { stripMarkdownToText } from '../utils/formatMath';
import { requestTutorReply } from '../services/aiClient';
import {
  TIMETABLE_STORAGE_KEY,
  addDaysKey,
  buildTimetable,
  parseStoredTimetable,
  parseSubjectsInput,
  timetableToCsv,
  timetableToText,
  toDateKey,
  validateTimetableInput,
  type StudyTimetable as StudyTimetableData,
} from '../utils/studyTimetable';

const inputClass =
  'w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100';
const labelClass = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5';

function downloadText(filename: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const TIMETABLE_DRAFT_KEY = 'studymate-timetable-draft-v1';

const PHASE_STYLES: Record<string, string> = {
  learn: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  revise: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  final: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
};

/**
 * AI Study Timetable Generator.
 * The day-wise plan is built instantly by the local scheduler (weighted
 * by weak/strong subjects, revision window, final mocks, light Sundays,
 * breaks) and saved to localStorage. Black Panther AI then adds
 * personalised tips on top when reachable — the plan never waits on AI.
 */
export const StudyTimetable: React.FC = () => {
  const { notify, preferredLanguage } = useApp();
  const today = toDateKey(new Date());
  const [subjectsText, setSubjectsText] = useState('Maths (weak), Physics, Chemistry, English (strong)');
  const [startDate, setStartDate] = useState(today);
  const [examDate, setExamDate] = useState(addDaysKey(today, 21));
  const [dailyHours, setDailyHours] = useState(3);
  const [useAiTips, setUseAiTips] = useState(true);
  const [timetable, setTimetable] = useState<StudyTimetableData | null>(null);
  const [error, setError] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [showAllDays, setShowAllDays] = useState(false);
  const aiAbortRef = useRef<AbortController | null>(null);

  // Restore the saved plan (and prefill the form from it).
  useEffect(() => {
    try {
      const saved = parseStoredTimetable(window.localStorage.getItem(TIMETABLE_STORAGE_KEY));
      if (!saved) {
        try {
          const draft = JSON.parse(
            window.localStorage.getItem(TIMETABLE_DRAFT_KEY) || 'null'
          ) as { subjectsText?: string; startDate?: string; examDate?: string; dailyHours?: number } | null;
          if (draft) {
            if (typeof draft.subjectsText === 'string') setSubjectsText(draft.subjectsText);
            if (typeof draft.startDate === 'string') setStartDate(draft.startDate);
            if (typeof draft.examDate === 'string') setExamDate(draft.examDate);
            if (typeof draft.dailyHours === 'number') setDailyHours(draft.dailyHours);
          }
        } catch {
          // corrupt draft: defaults stand
        }
      }
      if (saved) {
        setTimetable(saved);
        setSubjectsText(saved.subjects.map((s) => `${s.name} (${s.level})`).join(', '));
        setStartDate(saved.startDate);
        setExamDate(saved.examDate);
        setDailyHours(saved.dailyHours);
      }
    } catch {
      // localStorage unavailable — generator still works for the session.
    }
    return () => aiAbortRef.current?.abort();
  }, []);

  // Persist the form draft too: typed subjects/dates survive a refresh
  // even before "Generate" is pressed. (A generated plan still wins on
  // load and prefills the form from itself.)
  useEffect(() => {
    try {
      window.localStorage.setItem(
        TIMETABLE_DRAFT_KEY,
        JSON.stringify({ subjectsText, startDate, examDate, dailyHours })
      );
    } catch {
      // storage blocked: draft lasts for the session
    }
  }, [subjectsText, startDate, examDate, dailyHours]);

  const persist = (tt: StudyTimetableData) => {
    setTimetable(tt);
    try {
      window.localStorage.setItem(TIMETABLE_STORAGE_KEY, JSON.stringify(tt));
    } catch {
      // Storage full/blocked: plan stays visible for this session.
    }
  };

  const generate = async () => {
    const subjects = parseSubjectsInput(subjectsText);
    const validation = validateTimetableInput({ subjects, startDate, examDate, dailyHours });
    if (validation) {
      setError(validation);
      return;
    }
    setError('');
    setShowAllDays(false);
    const plan = buildTimetable({ subjects, startDate, examDate, dailyHours });
    persist(plan);
    notify(`Timetable ready: ${plan.days.length} study days until your exam.`, 'success');

    if (!useAiTips) return;
    // AI tips are an enhancement only — abort after 25s and keep the plan.
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 25000);
    setAiBusy(true);
    try {
      const reply = await requestTutorReply({
        question: [
          'I made a study timetable. Give me 4 short, practical tips (one line each, bullet list) to follow it well.',
          `Subjects: ${subjects.map((s) => `${s.name} (${s.level})`).join(', ')}.`,
          `Studying ${dailyHours} hours/day from ${startDate} until my exam on ${examDate}.`,
          'Focus on the weak subjects, revision and staying consistent. No timetable, tips only.',
        ].join(' '),
        mode: 'revision',
        language: preferredLanguage,
        hintsFirst: false,
        history: [],
        signal: controller.signal,
      });
      if (reply.source === 'ai' && reply.answer.trim()) {
        persist({ ...plan, source: 'ai', aiTips: reply.answer.trim() });
      }
    } catch {
      // Cancelled / AI unreachable: the local plan above already stands.
    } finally {
      window.clearTimeout(timer);
      setAiBusy(false);
    }
  };

  const clearPlan = () => {
    aiAbortRef.current?.abort();
    setTimetable(null);
    try {
      window.localStorage.removeItem(TIMETABLE_STORAGE_KEY);
    } catch {
      // ignore
    }
    notify('Saved timetable cleared.', 'info');
  };

  const printPlan = () => {
    if (!timetable) return;
    const esc = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const rows = timetable.days
      .map(
        (d) =>
          `<h3>${esc(d.weekday)} ${esc(d.date)} — ${esc(d.phase)} (${d.totalMinutes} min)</h3><ul>${d.blocks
            .map((b) => `<li>${b.minutes}m — <b>${esc(b.subject)}</b>: ${esc(b.focus)}</li>`)
            .join('')}</ul>`,
      )
      .join('');
    const tipsHtml = timetable.aiTips
      ? `<h3>Black Panther tips</h3><pre style="white-space:pre-wrap;font-family:inherit">${esc(stripMarkdownToText(timetable.aiTips))}</pre>`
      : '';
    const html = `<!doctype html><html><head><title>Study Timetable</title><meta charset="utf-8"><style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}h3{margin:18px 0 6px}li{margin:3px 0}</style></head><body><h1>AI StudyMate — Study Timetable</h1><p>Exam: ${esc(timetable.examDate)} · ${timetable.dailyHours}h/day</p>${rows}${tipsHtml}<script>window.onload=()=>window.print()<\/script></body></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const opened = window.open(url, '_blank');
    if (!opened) {
      downloadText('study-timetable.txt', timetableToText(timetable));
      notify('Print window was blocked — downloaded the timetable as text instead.', 'warning');
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const subjectMinutes = useMemo(() => {
    if (!timetable) return [];
    return timetable.subjects.map((s) => ({
      ...s,
      minutes: timetable.days
        .flatMap((d) => d.blocks)
        .filter((b) => b.subject === s.name)
        .reduce((sum, b) => sum + b.minutes, 0),
    }));
  }, [timetable]);

  const visibleDays = timetable
    ? showAllDays
      ? timetable.days
      : timetable.days.slice(0, 14)
    : [];

  return (
    <section
      aria-label="AI Study Timetable Generator"
      className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
    >
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
          <CalendarRange className="w-4 h-4 theme-accent-text" aria-hidden="true" />
          AI Study Timetable Generator
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Enter your subjects (mark <b>weak</b>/<b>strong</b>), exam date and daily hours —
          get a day-wise plan with more time for weak subjects, revision days, final mocks,
          breaks and light Sundays. Saved on this device.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label htmlFor="tt-subjects" className={labelClass}>Subjects (comma separated)</label>
          <input
            id="tt-subjects"
            type="text"
            value={subjectsText}
            onChange={(e) => setSubjectsText(e.target.value)}
            placeholder="Maths (weak), Physics, English (strong)"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="tt-start" className={labelClass}>Start date</label>
          <input id="tt-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="tt-exam" className={labelClass}>Exam date</label>
          <input id="tt-exam" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="tt-hours" className={labelClass}>Study hours per day</label>
          <input
            id="tt-hours"
            type="number"
            min={0.5}
            max={12}
            step={0.5}
            value={dailyHours}
            onChange={(e) => setDailyHours(Number(e.target.value))}
            className={inputClass}
          />
        </div>
        <label className="flex items-center gap-2 self-end min-h-[44px] text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={useAiTips}
            onChange={(e) => setUseAiTips(e.target.checked)}
            className="h-4 w-4 accent-[color:var(--accent)]"
          />
          Add Black Panther AI tips
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={generate}
        className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl btn-theme px-5 text-sm font-bold text-white"
      >
        <Wand2 className="w-4 h-4" aria-hidden="true" />
        {timetable ? 'Regenerate Timetable' : 'Generate My Timetable'}
      </button>

      {timetable && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-700 dark:text-slate-200">
              {timetable.days.length} study days
            </span>
            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-700 dark:text-slate-200">
              Exam {timetable.examDate}
            </span>
            {subjectMinutes.map((s) => (
              <span key={s.name} className="rounded-full bg-[color:var(--accent-soft)] px-2.5 py-1 theme-accent-text">
                {s.name} ({s.level}) · {Math.round(s.minutes / 60 * 10) / 10}h total
              </span>
            ))}
          </div>

          {aiBusy && (
            <p className="inline-flex items-center gap-2 text-xs font-medium theme-accent-text">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              Black Panther is adding personalised tips…
            </p>
          )}
          {timetable.aiTips && (
            <div className="rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color:var(--accent-soft)] px-4 py-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold theme-accent-text">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Black Panther tips
              </p>
              <FormattedProse content={timetable.aiTips} compact className="mt-1.5" />
            </div>
          )}

          <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
            {visibleDays.map((day) => (
              <article key={day.date} className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    {day.weekday} · {day.date}
                  </h3>
                  <span className="inline-flex items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${PHASE_STYLES[day.phase]}`}>
                      {day.phase}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">{day.totalMinutes} min</span>
                  </span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {day.blocks.map((block, idx) => (
                    <li key={`${day.date}-${idx}`} className="flex items-start gap-2 text-xs">
                      <span className="shrink-0 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        {block.minutes}m
                      </span>
                      {block.kind === 'break' ? (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Coffee className="w-3.5 h-3.5" aria-hidden="true" /> Break — {block.focus}
                        </span>
                      ) : (
                        <span className="min-w-0 text-slate-700 dark:text-slate-200">
                          <b className="text-slate-900 dark:text-white">{block.subject}</b>
                          {block.kind !== 'study' && (
                            <span className="ml-1.5 rounded bg-slate-200/70 dark:bg-slate-800 px-1 py-px text-[9px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                              {block.kind}
                            </span>
                          )}
                          <span className="block text-slate-500 dark:text-slate-400">{block.focus}</span>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          {timetable.days.length > 14 && (
            <button
              type="button"
              onClick={() => setShowAllDays((v) => !v)}
              className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold"
            >
              {showAllDays ? 'Show fewer days' : `Show all ${timetable.days.length} days`}
            </button>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadText('study-timetable.txt', timetableToText(timetable))}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download .txt
            </button>
            <button
              type="button"
              onClick={() => downloadText('study-timetable.csv', timetableToCsv(timetable), 'text/csv')}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" /> Download CSV
            </button>
            <button
              type="button"
              onClick={printPlan}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" /> Print
            </button>
            <button
              type="button"
              onClick={clearPlan}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-slate-500 hover:text-[#E63946]"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Clear saved plan
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default StudyTimetable;
