import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Crown, Gift, Lock, Palette, Snowflake, Sparkles, Target, Trophy, X, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DUPLICATE_GIFT_XP,
  SPIN_GIFTS,
  SPIN_SEGMENTS,
  SPIN_STATE_KEY,
  applySpinResult,
  canSpin,
  formatCountdownHms,
  giftCount,
  giftForSegment,
  isGiftUnlocked,
  msUntilNextSpin,
  nextSpinAt,
  parseSpinState,
  pickSegmentIndex,
  segmentCentreDeg,
  targetRotationForSegment,
  unlockedGiftCount,
  type SpinGiftKind,
  type SpinSegment,
  type SpinState,
} from '../utils/spinLearn';

/**
 * Spin & Learn daily reward wheel (AI StudyMate v8, piece C).
 *
 * - Exactly one spin per 24 hours from the last spin timestamp (not the
 *   calendar day), with a live hh:mm:ss countdown; state in localStorage
 *   ('studymate-spin-learn-v1'): last spin timestamp, banked bonus XP,
 *   streak freezes, extra-quiz boosts, badges, gift collection, history.
 * - Winning a segment unlocks its gift (XP packs, badge, freeze shield,
 *   Panther theme, crown avatar frame); duplicates count up and convert
 *   to bonus XP. Collection grid shows locked vs unlocked gifts.
 * - AppContext has no generic add-XP action (XP comes from
 *   recordQuizCompletion), so wheel XP is banked + shown locally rather
 *   than faked into quiz XP. Extra-quiz wins deep-link to Quizzes.
 * - The result is persisted the moment the spin starts (no re-roll by
 *   closing mid-spin); the 3D-tilted wheel then animates to it with a
 *   cubic-bezier ease-out. prefers-reduced-motion gets an instant result.
 */

const SPIN_DURATION_MS = 4200;

function loadState(): SpinState {
  try {
    return parseSpinState(localStorage.getItem(SPIN_STATE_KEY));
  } catch {
    return parseSpinState(null);
  }
}

function saveState(state: SpinState): void {
  try {
    localStorage.setItem(SPIN_STATE_KEY, JSON.stringify(state));
  } catch {
    // Storage full/blocked — the win still shows for this session.
  }
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Conic-gradient painting the 8 slices clockwise from the top pointer. */
function wheelBackground(): string {
  const seg = 360 / SPIN_SEGMENTS.length;
  const stops = SPIN_SEGMENTS.map((segment, i) => {
    const start = i * seg;
    const end = start + seg;
    // Two stops per slice give each segment a soft 3D sheen.
    return `${segment.colorFrom} ${start}deg ${start + seg / 2}deg, ${segment.colorTo} ${start + seg / 2}deg ${end}deg`;
  });
  return `conic-gradient(from 0deg, ${stops.join(', ')})`;
}

function giftIcon(kind: SpinGiftKind, className: string) {
  switch (kind) {
    case 'badge': return <Award className={className} aria-hidden="true" />;
    case 'streak_freeze': return <Snowflake className={className} aria-hidden="true" />;
    case 'avatar_frame': return <Crown className={className} aria-hidden="true" />;
    case 'theme': return <Palette className={className} aria-hidden="true" />;
    case 'quiz_boost': return <Target className={className} aria-hidden="true" />;
    default: return <Zap className={className} aria-hidden="true" />;
  }
}

const SpinAndLearn: React.FC = () => {
  const { notify, setView } = useApp();
  const [state, setState] = useState<SpinState>(loadState);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [wonSegment, setWonSegment] = useState<SpinSegment | null>(null);
  const [wonWasDuplicate, setWonWasDuplicate] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const timeoutRef = useRef<number | null>(null);
  const resultCloseRef = useRef<HTMLButtonElement | null>(null);

  const spinAvailable = canSpin(state, nowMs) && !spinning;
  const cooldownMs = msUntilNextSpin(state, nowMs);
  const unlockAt = nextSpinAt(state, nowMs);
  const lastWin = state.history[0] ?? null;
  const unlockedGifts = unlockedGiftCount(state);

  /* Tick every second so the hh:mm:ss countdown is live and the spin
     unlocks the moment 24h have passed, without a reload. */
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  /* Another tab spinning updates this one too (no double-spin). */
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SPIN_STATE_KEY) setState(loadState());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(
    () => () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    },
    []
  );

  useEffect(() => {
    if (!resultOpen) return;
    resultCloseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setResultOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resultOpen]);

  const spin = useCallback(() => {
    if (spinning) return;
    const spinAt = Date.now();
    // Re-read storage so a second tab cannot double-spin within 24 hours.
    const fresh = loadState();
    if (!canSpin(fresh, spinAt)) {
      setState(fresh);
      setNowMs(spinAt);
      notify(
        `Next spin in ${formatCountdownHms(msUntilNextSpin(fresh, spinAt))} — one spin every 24 hours.`,
        'info'
      );
      return;
    }
    const index = pickSegmentIndex(Math.random());
    const segment = SPIN_SEGMENTS[index];
    setWonWasDuplicate(isGiftUnlocked(fresh, segment.id));
    const nextState = applySpinResult(fresh, segment, spinAt);
    saveState(nextState);
    setState(nextState);
    setWonSegment(segment);
    setResultOpen(false);

    const reduced = prefersReducedMotion();
    const jitter = (Math.random() * 2 - 1) * 0.3;
    setRotation((current) =>
      targetRotationForSegment(current, index, SPIN_SEGMENTS.length, reduced ? 1 : 6, jitter)
    );
    setSpinning(true);
    timeoutRef.current = window.setTimeout(
      () => {
        setSpinning(false);
        setResultOpen(true);
        notify(`Spin & Learn: ${segment.title}`, 'success');
        try {
          navigator.vibrate?.([40, 60, 40]);
        } catch {
          // vibration unsupported
        }
      },
      reduced ? 60 : SPIN_DURATION_MS + 80
    );
  }, [notify, spinning]);

  const background = useMemo(wheelBackground, []);
  const seg = 360 / SPIN_SEGMENTS.length;

  return (
    <>
      {/* ------------------------------------------------ Entry card + wheel */}
      <article className="landing-glass-card card-3d relative overflow-hidden rounded-3xl border border-white/40 p-4 shadow-md dark:border-white/10 sm:rounded-[1.75rem] sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-14 -top-14 h-40 w-40 rounded-full bg-[radial-gradient(circle_at_32%_28%,rgba(255,255,255,0.7),rgba(217,119,6,0.45)_55%,transparent_72%)]"
        />
        <div className="relative">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg [transform:perspective(400px)_rotateX(10deg)_rotateY(12deg)]"
              style={{
                backgroundImage:
                  'radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, #fbbf24, #d97706)',
              }}
            >
              <Gift className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                New · Spin &amp; Learn
              </p>
              <h2 className="font-display mt-0.5 text-lg font-extrabold leading-tight text-slate-900 dark:text-white sm:text-xl">
                Reward wheel &amp; gifts
              </h2>
              <p className="mt-1 text-sm leading-snug text-slate-500 dark:text-slate-400">
                One free spin every 24 hours — unlock gifts: XP packs, badges, a freeze shield, theme &amp; avatar frame.
              </p>
            </div>
          </div>

          {/* Wheel */}
          <div className="mt-4 flex flex-col items-center">
            <div className="relative [perspective:700px]">
              {/* Pointer */}
              <div
                aria-hidden="true"
                className="absolute left-1/2 top-[-6px] z-20 h-0 w-0 -translate-x-1/2 border-x-[11px] border-t-[18px] border-x-transparent border-t-amber-500 drop-shadow"
              />
              <div
                aria-hidden="true"
                className="[transform:rotateX(7deg)] [transform-style:preserve-3d]"
              >
                <div
                  role="img"
                  aria-label={
                    spinning
                      ? 'Reward wheel spinning'
                      : `Reward wheel with ${SPIN_SEGMENTS.map((s) => s.label).join(', ')}`
                  }
                  className="relative h-[min(68vw,260px)] w-[min(68vw,260px)] rounded-full shadow-[0_18px_36px_rgba(0,0,0,0.28),inset_0_0_0_6px_rgba(255,255,255,0.85),inset_0_-14px_28px_rgba(0,0,0,0.25)] ring-4 ring-amber-400/70"
                  style={{
                    background,
                    transform: `rotate(${rotation}deg)`,
                    transition: spinning
                      ? `transform ${SPIN_DURATION_MS}ms cubic-bezier(0.12, 0.8, 0.08, 1)`
                      : 'none',
                  }}
                >
                  {SPIN_SEGMENTS.map((segment, i) => (
                    <span
                      key={segment.id}
                      aria-hidden="true"
                      className="absolute left-1/2 top-1/2 origin-center text-[0.62rem] font-extrabold uppercase tracking-wide text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.55)]"
                      style={{
                        transform: `translate(-50%, -50%) rotate(${segmentCentreDeg(i, SPIN_SEGMENTS.length)}deg) translateY(calc(min(68vw, 260px) * -0.36)) rotate(90deg)`,
                        width: '4.2rem',
                        textAlign: 'center',
                      }}
                    >
                      {segment.label}
                    </span>
                  ))}
                  {/* Slice dividers */}
                  {SPIN_SEGMENTS.map((segment, i) => (
                    <span
                      key={`divider-${segment.id}`}
                      aria-hidden="true"
                      className="absolute left-1/2 top-1/2 h-1/2 w-[2px] origin-bottom bg-white/70"
                      style={{
                        transform: `translate(-50%, -100%) rotate(${i * seg}deg)`,
                        transformOrigin: '50% 100%',
                      }}
                    />
                  ))}
                </div>
              </div>
              {/* Hub */}
              <div
                aria-hidden="true"
                className="absolute left-1/2 top-1/2 z-10 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-amber-600 shadow-[0_8px_20px_rgba(0,0,0,0.3),inset_0_-6px_12px_rgba(217,119,6,0.25)] ring-4 ring-amber-300"
              >
                <Sparkles className="h-7 w-7" />
              </div>
            </div>

            <button
              type="button"
              onClick={spin}
              disabled={!spinAvailable}
              aria-live="polite"
              className="mt-5 inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl bg-amber-500 px-6 py-3 text-sm font-extrabold text-white shadow-lg transition hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none dark:disabled:bg-white/15"
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              {spinning
                ? 'Spinning…'
                : spinAvailable
                  ? 'Spin now — free'
                  : `Next spin in ${formatCountdownHms(cooldownMs)}`}
            </button>

            {!spinAvailable && !spinning && (
              <p className="mt-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400" aria-live="off">
                {lastWin && (
                  <>
                    Last win: <span className="text-amber-600 dark:text-amber-300">{lastWin.title}</span>
                    {' · '}
                  </>
                )}
                Next spin unlocks in{' '}
                <span className="font-mono font-extrabold tabular-nums text-slate-700 dark:text-slate-200">
                  {formatCountdownHms(cooldownMs)}
                </span>
                {unlockAt !== null && (
                  <>
                    {' '}(
                    {new Date(unlockAt).toLocaleString(undefined, {
                      day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
                    })}
                    )
                  </>
                )}
              </p>
            )}

            {/* Banked rewards */}
            <dl className="mt-4 grid w-full grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-amber-50 px-2 py-2.5 dark:bg-amber-500/10">
                <dt className="flex items-center justify-center gap-1 text-[0.62rem] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                  <Zap className="h-3 w-3" aria-hidden="true" /> Bonus XP
                </dt>
                <dd className="font-display mt-0.5 text-base font-extrabold text-slate-900 dark:text-white">
                  {state.totalBonusXp.toLocaleString()}
                </dd>
              </div>
              <div className="rounded-2xl bg-sky-50 px-2 py-2.5 dark:bg-sky-500/10">
                <dt className="flex items-center justify-center gap-1 text-[0.62rem] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                  <Snowflake className="h-3 w-3" aria-hidden="true" /> Freezes
                </dt>
                <dd className="font-display mt-0.5 text-base font-extrabold text-slate-900 dark:text-white">
                  {state.streakFreezes}
                </dd>
              </div>
              <div className="rounded-2xl bg-fuchsia-50 px-2 py-2.5 dark:bg-fuchsia-500/10">
                <dt className="flex items-center justify-center gap-1 text-[0.62rem] font-bold uppercase tracking-wide text-fuchsia-700 dark:text-fuchsia-300">
                  <Award className="h-3 w-3" aria-hidden="true" /> Badges
                </dt>
                <dd className="font-display mt-0.5 text-base font-extrabold text-slate-900 dark:text-white">
                  {state.badges.length}
                </dd>
              </div>
            </dl>
            {state.extraQuizzes > 0 && (
              <p className="mt-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                {state.extraQuizzes} extra-quiz boost{state.extraQuizzes === 1 ? '' : 's'} banked
              </p>
            )}

            {/* Gift collection */}
            <div className="mt-5 w-full">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                  <Gift className="h-4 w-4 text-amber-500" aria-hidden="true" />
                  Gift collection
                </h3>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
                  {unlockedGifts}/{SPIN_GIFTS.length} unlocked
                </span>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/60"
                role="progressbar"
                aria-valuenow={unlockedGifts}
                aria-valuemin={0}
                aria-valuemax={SPIN_GIFTS.length}
                aria-label={`${unlockedGifts} of ${SPIN_GIFTS.length} gifts unlocked`}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500"
                  style={{ width: `${(unlockedGifts / SPIN_GIFTS.length) * 100}%` }}
                />
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SPIN_GIFTS.map((gift) => {
                  const count = giftCount(state, gift.id);
                  const unlocked = count > 0;
                  const segment = SPIN_SEGMENTS.find((seg) => seg.id === gift.id);
                  return (
                    <li
                      key={gift.id}
                      className={`relative rounded-2xl border px-2.5 py-3 text-center ${
                        unlocked
                          ? 'border-amber-300/70 bg-amber-50/80 shadow-sm dark:border-amber-500/30 dark:bg-amber-500/10'
                          : 'border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-white/5'
                      }`}
                      aria-label={
                        unlocked
                          ? `${gift.name}, unlocked${count > 1 ? `, won ${count} times` : ''}`
                          : `${gift.name}, locked. Win ${segment?.label ?? gift.name} on the wheel to unlock.`
                      }
                    >
                      {count > 1 && (
                        <span className="absolute right-1.5 top-1.5 rounded-full bg-amber-500 px-1.5 py-px text-[10px] font-extrabold text-white">
                          ×{count}
                        </span>
                      )}
                      <span
                        aria-hidden="true"
                        className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full text-white shadow ${
                          unlocked ? '' : 'opacity-45 grayscale'
                        }`}
                        style={{
                          backgroundImage: segment
                            ? `radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, ${segment.colorFrom}, ${segment.colorTo})`
                            : undefined,
                        }}
                      >
                        {unlocked ? giftIcon(gift.kind, 'h-5 w-5') : <Lock className="h-5 w-5" />}
                      </span>
                      <p className={`mt-1.5 text-[11px] font-extrabold leading-tight ${unlocked ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>
                        {gift.name}
                      </p>
                      <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        {unlocked ? gift.kindLabel : `Locked · win ${segment?.label ?? ''}`}
                      </p>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
                Duplicate gifts count up and convert to +{DUPLICATE_GIFT_XP} bonus XP.
              </p>
            </div>
          </div>
        </div>
      </article>

      {/* ------------------------------------------------ Result modal */}
      {resultOpen && wonSegment && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`You won ${wonSegment.title}`}
          onClick={() => setResultOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl bg-white p-6 text-center shadow-2xl dark:bg-slate-900 sm:rounded-3xl motion-safe:animate-[badge-pop_0.35s_ease-out]"
            onClick={(event) => event.stopPropagation()}
          >
            <span
              aria-hidden="true"
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-full text-white shadow-lg [transform:perspective(400px)_rotateX(12deg)]"
              style={{
                backgroundImage: `radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, ${wonSegment.colorFrom}, ${wonSegment.colorTo})`,
              }}
            >
              {wonSegment.kind === 'streak_freeze' ? (
                <Snowflake className="h-8 w-8" />
              ) : wonSegment.kind === 'badge' ? (
                <Award className="h-8 w-8" />
              ) : wonSegment.kind === 'extra_quiz' ? (
                <Target className="h-8 w-8" />
              ) : (
                <Trophy className="h-8 w-8" />
              )}
            </span>
            <p className="mt-3 text-xs font-bold uppercase tracking-wide text-amber-600 dark:text-amber-300">
              You won
            </p>
            <h2 className="font-display mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
              {wonSegment.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              {wonSegment.description}
            </p>
            {giftForSegment(wonSegment.id) && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1 text-xs font-extrabold text-violet-800 dark:bg-violet-500/15 dark:text-violet-200">
                <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                {wonWasDuplicate
                  ? `${giftForSegment(wonSegment.id)!.name} ×${giftCount(state, wonSegment.id)} — duplicate converted to +${DUPLICATE_GIFT_XP} XP`
                  : `New gift unlocked: ${giftForSegment(wonSegment.id)!.name}!`}
              </p>
            )}
            {wonSegment.xp > 0 && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                +{wonSegment.xp} bonus XP banked · total {state.totalBonusXp.toLocaleString()}
              </p>
            )}
            <div className="mt-5 flex flex-col gap-2">
              {wonSegment.kind === 'extra_quiz' && (
                <button
                  type="button"
                  onClick={() => {
                    setResultOpen(false);
                    setView('quizzes');
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-violet-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  <Target className="h-4 w-4" aria-hidden="true" />
                  Start a quiz now
                </button>
              )}
              <button
                ref={resultCloseRef}
                type="button"
                onClick={() => setResultOpen(false)}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Collect &amp; continue
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-400">
              Next free spin in 24 hours. Padichitu vaa, champion!
            </p>
          </div>
        </div>
      )}
    </>
  );
};

export default SpinAndLearn;
