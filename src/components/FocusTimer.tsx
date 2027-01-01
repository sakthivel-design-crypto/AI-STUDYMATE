import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Coffee, Pause, Pencil, Play, RotateCcw, Timer, Trash2, Trophy, X } from 'lucide-react';
import {
  FOCUS_CYCLE_PRESETS,
  FOCUS_LOG_KEY,
  FOCUS_MINUTES_KEY,
  FOCUS_SAVED_PRESETS_KEY,
  FOCUS_TIMER_STATE_KEY,
  addFocusSession,
  clampBreakMinutes,
  clampCustomMinutes,
  dateKeyFor,
  focusMinutesOn,
  formatCountdown,
  makeFocusSession,
  makeSavedPreset,
  parseFocusLog,
  parseFocusTimerState,
  parseSavedPresets,
  progressFraction,
  removeSavedPreset,
  ringDashOffset,
  totalFocusMinutes,
  upsertSavedPreset,
  type FocusSessionEntry,
  type FocusSessionKind,
  type SavedFocusPreset,
} from '../utils/focusTimer';

/**
 * Self-contained Pomodoro focus timer card (AI StudyMate v7, part B).
 *
 * Mount anywhere, no props required, e.g. on the Dashboard or Study Planner:
 *   import FocusTimer from './components/FocusTimer';
 *   <FocusTimer />
 *
 * Runs a focus→break cycle: built-in cycles (Classic 25/5 default,
 * Deep 50/10, Sprint 15/3), manual custom focus + break minutes, and
 * named saved presets (save / edit / remove) persisted locally.
 * When focus completes the break auto-starts; after the break the next
 * focus round is ready. Completion beep + vibration on every phase.
 *
 * Completed focus sessions persist to localStorage:
 *   'studymate-focus-minutes' — running total of focus minutes (number)
 *   'studymate-focus-log'     — JSON array of completed sessions
 *   'studymate-focus-saved-presets-v1' — named custom presets
 * Breaks are logged but never counted toward focus minutes.
 */

const RING_RADIUS = 84;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function loadLog(): FocusSessionEntry[] {
  try {
    return parseFocusLog(localStorage.getItem(FOCUS_LOG_KEY));
  } catch {
    return [];
  }
}

function loadTimerState() {
  try {
    return parseFocusTimerState(localStorage.getItem(FOCUS_TIMER_STATE_KEY));
  } catch {
    return null;
  }
}

function persistTimerState(state: {
  kind: FocusSessionKind; focusMinutes: number; breakMinutes: number;
  endAt: number | null; remainingSeconds: number; running: boolean;
}): void {
  try {
    localStorage.setItem(FOCUS_TIMER_STATE_KEY, JSON.stringify(state));
  } catch {
    // Storage full/blocked: timer still runs for this session.
  }
}

function loadSavedPresets(): SavedFocusPreset[] {
  try {
    return parseSavedPresets(localStorage.getItem(FOCUS_SAVED_PRESETS_KEY));
  } catch {
    return [];
  }
}

function persistSavedPresets(presets: SavedFocusPreset[]): void {
  try {
    localStorage.setItem(FOCUS_SAVED_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Storage full/blocked: presets stay for this session.
  }
}

function loadStoredTotal(log: FocusSessionEntry[]): number {
  try {
    const raw = Number(localStorage.getItem(FOCUS_MINUTES_KEY));
    if (Number.isFinite(raw) && raw >= 0) return Math.floor(raw);
  } catch {
    // fall through to the log-derived total
  }
  return totalFocusMinutes(log);
}

/** Three short WebAudio beeps; silently no-ops where audio is unavailable. */
function playCompletionBeeps(): void {
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    const startAt = ctx.currentTime;
    [0, 0.28, 0.56].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = i === 2 ? 1174.66 : 880; // A5, A5, D6
      gain.gain.setValueAtTime(0.0001, startAt + offset);
      gain.gain.exponentialRampToValueAtTime(0.22, startAt + offset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + offset + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(startAt + offset);
      osc.stop(startAt + offset + 0.26);
    });
    window.setTimeout(() => void ctx.close().catch(() => undefined), 1200);
  } catch {
    // Audio blocked/unavailable — vibration + on-screen message still fire.
  }
}

const FocusTimer: React.FC = () => {
  // Restore an in-progress/paused timer across refresh or app close.
  const [restored] = useState(loadTimerState);
  const [kind, setKind] = useState<FocusSessionKind>(restored?.kind ?? 'focus');
  const [activePresetId, setActivePresetId] = useState<string>('classic-25-5');
  const [focusMinutes, setFocusMinutes] = useState(restored?.focusMinutes ?? 25);
  const [breakMinutes, setBreakMinutes] = useState(restored?.breakMinutes ?? 5);
  const [remainingSeconds, setRemainingSeconds] = useState(
    restored?.remainingSeconds ?? 25 * 60
  );
  const [running, setRunning] = useState(Boolean(restored?.running));
  const [focusInput, setFocusInput] = useState(String(restored?.focusMinutes ?? 25));
  const [breakInput, setBreakInput] = useState(String(restored?.breakMinutes ?? 5));
  const [presetName, setPresetName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savedPresets, setSavedPresets] = useState<SavedFocusPreset[]>(loadSavedPresets);
  const [status, setStatus] = useState('');
  const [log, setLog] = useState<FocusSessionEntry[]>(() => loadLog());
  const [totalMinutes, setTotalMinutes] = useState<number>(() =>
    loadStoredTotal(loadLog())
  );

  const endAtRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const durationMinutes = kind === 'focus' ? focusMinutes : breakMinutes;
  const totalSeconds = durationMinutes * 60;
  const fraction = progressFraction(remainingSeconds, totalSeconds);
  const todayMinutes = useMemo(
    () => focusMinutesOn(log, dateKeyFor(new Date())),
    [log]
  );
  const recentSessions = useMemo(() => [...log].slice(-5).reverse(), [log]);

  const stopInterval = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => stopInterval, [stopInterval]);

  // Persist in-progress state (not every tick: endAt carries the clock).
  useEffect(() => {
    persistTimerState({
      kind, focusMinutes, breakMinutes,
      endAt: running ? endAtRef.current : null,
      remainingSeconds, running,
    });
    // remainingSeconds intentionally excluded: ticking must not rewrite
    // storage every 250ms; pause/reset/start changes cover the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, focusMinutes, breakMinutes, running]);

  const resumedRef = useRef(false);
  useEffect(() => {
    if (resumedRef.current || !restored) return;
    resumedRef.current = true;
    if (restored.expired) {
      // Phase finished while the app was closed: log it as completed.
      completeRef.current();
    } else if (restored.running && restored.endAt) {
      endAtRef.current = restored.endAt;
      intervalRef.current = window.setInterval(tick, 250);
      setStatus('Timer resumed where you left off.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tick = useCallback(() => {
    if (endAtRef.current === null) return;
    const left = Math.max(0, Math.round((endAtRef.current - Date.now()) / 1000));
    setRemainingSeconds(left);
    if (left <= 0) completeRef.current();
  }, []);

  /** Start a phase from its full duration (used for focus→break auto-advance). */
  const startPhase = useCallback(
    (nextKind: FocusSessionKind, minutes: number) => {
      stopInterval();
      completedRef.current = false;
      setKind(nextKind);
      setRemainingSeconds(minutes * 60);
      endAtRef.current = Date.now() + minutes * 60 * 1000;
      setRunning(true);
      intervalRef.current = window.setInterval(tick, 250);
    },
    [stopInterval, tick]
  );

  const completeSession = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    stopInterval();
    endAtRef.current = null;

    const entry = makeFocusSession(durationMinutes, kind);
    setLog((prev) => {
      const next = addFocusSession(prev, entry);
      try {
        localStorage.setItem(FOCUS_LOG_KEY, JSON.stringify(next));
      } catch {
        // Storage full/blocked: keep the in-memory log for this session.
      }
      return next;
    });

    playCompletionBeeps();
    try {
      navigator.vibrate?.([200, 100, 200, 100, 400]);
    } catch {
      // Vibration unsupported — fine.
    }

    if (kind === 'focus') {
      setTotalMinutes((prev) => {
        const next = prev + durationMinutes;
        try {
          localStorage.setItem(FOCUS_MINUTES_KEY, String(next));
        } catch {
          // ignore — log above is the durable record when available
        }
        return next;
      });
      setStatus(
        `Focus complete — ${durationMinutes} minutes logged. Break started (${breakMinutes} min), champion!`
      );
      startPhase('break', breakMinutes);
    } else {
      setRunning(false);
      setKind('focus');
      setRemainingSeconds(focusMinutes * 60);
      setStatus('Break over — next focus round is ready. Press Start when you are!');
    }
  }, [breakMinutes, durationMinutes, focusMinutes, kind, startPhase, stopInterval]);

  // Keep the latest completion handler reachable from the interval tick.
  const completeRef = useRef(completeSession);
  completeRef.current = completeSession;

  const start = useCallback(() => {
    if (running) return;
    const fromSeconds = remainingSeconds > 0 ? remainingSeconds : totalSeconds;
    if (remainingSeconds <= 0) setRemainingSeconds(totalSeconds);
    completedRef.current = false;
    endAtRef.current = Date.now() + fromSeconds * 1000;
    setStatus('');
    setRunning(true);
    stopInterval();
    intervalRef.current = window.setInterval(tick, 250);
  }, [remainingSeconds, running, stopInterval, tick, totalSeconds]);

  const pause = useCallback(() => {
    stopInterval();
    setRunning(false);
    endAtRef.current = null;
  }, [stopInterval]);

  const reset = useCallback(() => {
    stopInterval();
    setRunning(false);
    completedRef.current = false;
    endAtRef.current = null;
    setKind('focus');
    setRemainingSeconds(focusMinutes * 60);
    setStatus('');
  }, [focusMinutes, stopInterval]);

  /** Apply a focus/break pair and get the focus phase ready. */
  const selectCycle = useCallback(
    (focus: number, brk: number, presetId: string) => {
      stopInterval();
      setRunning(false);
      completedRef.current = false;
      endAtRef.current = null;
      setFocusMinutes(focus);
      setBreakMinutes(brk);
      setFocusInput(String(focus));
      setBreakInput(String(brk));
      setKind('focus');
      setActivePresetId(presetId);
      setRemainingSeconds(focus * 60);
    },
    [stopInterval]
  );

  const applyCustom = () => {
    const focus = clampCustomMinutes(Number(focusInput));
    const brk = clampBreakMinutes(Number(breakInput));
    selectCycle(focus, brk, 'custom');
    setStatus(`Custom cycle set: ${focus} min focus → ${brk} min break.`);
  };

  const savePreset = () => {
    const preset = makeSavedPreset(
      presetName,
      Number(focusInput),
      Number(breakInput),
      editingId ?? undefined
    );
    const next = upsertSavedPreset(savedPresets, preset);
    setSavedPresets(next);
    persistSavedPresets(next);
    setEditingId(null);
    setPresetName('');
    selectCycle(preset.focusMinutes, preset.breakMinutes, preset.id);
    setStatus(
      `Preset "${preset.name}" saved (${preset.focusMinutes}/${preset.breakMinutes}) and applied.`
    );
  };

  const editPreset = (preset: SavedFocusPreset) => {
    setEditingId(preset.id);
    setPresetName(preset.name);
    setFocusInput(String(preset.focusMinutes));
    setBreakInput(String(preset.breakMinutes));
    setStatus(`Editing "${preset.name}" — change name/minutes, then Update preset.`);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setPresetName('');
    setStatus('');
  };

  const deletePreset = (preset: SavedFocusPreset) => {
    const next = removeSavedPreset(savedPresets, preset.id);
    setSavedPresets(next);
    persistSavedPresets(next);
    if (editingId === preset.id) cancelEdit();
    setStatus(`Preset "${preset.name}" removed.`);
  };

  const isBreak = kind === 'break';

  return (
    <section
      aria-label="Focus timer"
      className="card-theme card-3d w-full max-w-md mx-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-blue-600 text-white shadow-md">
            {isBreak ? (
              <Coffee className="h-4.5 w-4.5" aria-hidden="true" />
            ) : (
              <Timer className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </span>
          {isBreak ? 'Break Timer' : 'Focus Timer'}
        </h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          {totalMinutes} min total
        </span>
      </div>

      {/* Built-in cycles */}
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Built-in focus cycles">
        {FOCUS_CYCLE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              selectCycle(preset.focusMinutes, preset.breakMinutes, preset.id);
              setStatus('');
            }}
            aria-pressed={activePresetId === preset.id}
            className={`min-h-[44px] rounded-xl px-3.5 text-xs font-bold transition-all cursor-pointer ${
              activePresetId === preset.id
                ? 'btn-theme text-white shadow-md'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {preset.label}
          </button>
        ))}
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          Cycle: {focusMinutes} min focus → {breakMinutes} min break
        </span>
      </div>

      {/* Manual custom focus + break minutes */}
      <div className="mt-3 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
        <div>
          <label htmlFor="focus-custom-minutes" className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
            Focus minutes
          </label>
          <input
            id="focus-custom-minutes"
            type="number"
            inputMode="numeric"
            min={1}
            max={180}
            value={focusInput}
            onChange={(e) => setFocusInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') applyCustom(); }}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label htmlFor="break-custom-minutes" className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
            Break minutes
          </label>
          <input
            id="break-custom-minutes"
            type="number"
            inputMode="numeric"
            min={1}
            max={60}
            value={breakInput}
            onChange={(e) => setBreakInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') applyCustom(); }}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
          />
        </div>
        <button
          type="button"
          onClick={applyCustom}
          aria-pressed={activePresetId === 'custom'}
          className={`min-h-[44px] rounded-xl px-3.5 text-xs font-bold transition-all cursor-pointer ${
            activePresetId === 'custom'
              ? 'btn-theme text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Apply custom
        </button>
      </div>

      {/* Save / edit named preset */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <label htmlFor="focus-preset-name" className="sr-only">Preset name</label>
        <input
          id="focus-preset-name"
          type="text"
          maxLength={40}
          value={presetName}
          onChange={(e) => setPresetName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') savePreset(); }}
          placeholder="Preset name (e.g. Exam Sprint)"
          className="min-w-0 flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          onClick={savePreset}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 text-xs font-bold text-white shadow transition hover:bg-violet-500 cursor-pointer"
        >
          <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
          {editingId ? 'Update preset' : 'Save preset'}
        </button>
        {editingId && (
          <button
            type="button"
            onClick={cancelEdit}
            className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-bold cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" /> Cancel
          </button>
        )}
      </div>

      {/* Saved presets */}
      {savedPresets.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="Saved focus presets">
          {savedPresets.map((preset) => (
            <li
              key={preset.id}
              className={`inline-flex items-center overflow-hidden rounded-xl border ${
                activePresetId === preset.id
                  ? 'border-violet-400 bg-violet-50 dark:border-violet-500/50 dark:bg-violet-500/10'
                  : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60'
              } ${editingId === preset.id ? 'ring-2 ring-amber-400' : ''}`}
            >
              <button
                type="button"
                onClick={() => {
                  selectCycle(preset.focusMinutes, preset.breakMinutes, preset.id);
                  setStatus(`Preset "${preset.name}" applied: ${preset.focusMinutes} min focus → ${preset.breakMinutes} min break.`);
                }}
                aria-pressed={activePresetId === preset.id}
                className="min-h-[44px] px-3 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                {preset.name}
                <span className="ml-1.5 font-mono font-semibold text-slate-500 dark:text-slate-400">
                  {preset.focusMinutes}/{preset.breakMinutes}
                </span>
              </button>
              <button
                type="button"
                onClick={() => editPreset(preset)}
                aria-label={`Edit preset ${preset.name}`}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-500 hover:text-violet-600 cursor-pointer"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => deletePreset(preset)}
                aria-label={`Remove preset ${preset.name}`}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-500 hover:text-[#E63946] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Animated ring */}
      <div className="relative mx-auto mt-5 h-52 w-52 max-w-full">
        <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" role="img" aria-label={`${formatCountdown(remainingSeconds)} remaining`}>
          <defs>
            <linearGradient id="focus-ring-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={isBreak ? '#34d399' : '#8b5cf6'} />
              <stop offset="55%" stopColor={isBreak ? '#2dd4bf' : '#3b82f6'} />
              <stop offset="100%" stopColor={isBreak ? '#38bdf8' : '#ec4899'} />
            </linearGradient>
          </defs>
          <circle
            cx="100"
            cy="100"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="14"
            className="stroke-slate-200 dark:stroke-slate-800"
          />
          <circle
            cx="100"
            cy="100"
            r={RING_RADIUS}
            fill="none"
            stroke="url(#focus-ring-gradient)"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={ringDashOffset(fraction, RING_CIRCUMFERENCE)}
            style={{ transition: 'stroke-dashoffset 0.35s linear' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="font-display text-5xl font-black tabular-nums tracking-tight text-slate-900 dark:text-white">
            {formatCountdown(remainingSeconds)}
          </p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
            {running ? (isBreak ? 'Relaxing…' : 'Focusing…') : remainingSeconds === 0 ? 'Done!' : 'Ready'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Today: {todayMinutes} focus min
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="mt-5 flex items-center justify-center gap-2.5">
        {running ? (
          <button
            type="button"
            onClick={pause}
            className="min-h-[48px] inline-flex items-center gap-2 rounded-2xl bg-amber-500 px-6 text-sm font-bold text-white shadow-lg transition-transform hover:-translate-y-0.5 cursor-pointer"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
            Pause
          </button>
        ) : (
          <button
            type="button"
            onClick={start}
            className="min-h-[48px] inline-flex items-center gap-2 rounded-2xl btn-theme px-6 text-sm font-bold text-white shadow-lg transition-transform hover:-translate-y-0.5 cursor-pointer"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            {remainingSeconds > 0 && remainingSeconds < totalSeconds ? 'Resume' : 'Start'}
          </button>
        )}
        <button
          type="button"
          onClick={reset}
          className="min-h-[48px] inline-flex items-center gap-2 rounded-2xl border border-slate-300 dark:border-slate-700 px-5 text-sm font-bold text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Reset
        </button>
      </div>

      <p aria-live="polite" className="mt-3 min-h-[1.25rem] text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400">
        {status}
      </p>

      {/* Recent sessions */}
      {recentSessions.length > 0 && (
        <div className="mt-2 border-t border-slate-200 dark:border-slate-800 pt-3">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
            Recent sessions
          </h3>
          <ul className="mt-2 space-y-1.5">
            {recentSessions.map((entry, i) => (
              <li
                key={`${entry.completedAt}-${i}`}
                className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-950/60 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  {entry.kind === 'break' ? (
                    <Coffee className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Timer className="h-3.5 w-3.5 text-violet-500" aria-hidden="true" />
                  )}
                  {entry.kind === 'break' ? 'Break' : 'Focus'} · {entry.minutes} min
                </span>
                <span className="tabular-nums text-slate-400 dark:text-slate-500">
                  {new Date(entry.completedAt).toLocaleString(undefined, {
                    day: 'numeric',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

export default FocusTimer;
