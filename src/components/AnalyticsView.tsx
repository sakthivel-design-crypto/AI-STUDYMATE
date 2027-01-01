import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Clock3, Flame, Sparkles, Target, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildPersonalizedRecommendations } from '../utils/gamification';

/**
 * AnalyticsView v13 — "data lab" redesign, simpler and clearer:
 * exactly four charts, one per card, stacked full-width on phones —
 * weekly XP bars, accuracy line (last 6 sessions), subject donut and
 * XP level ring. The old 12-week heatmap and the accuracy/XP trend
 * toggle are gone (clutter). Every value is always visible as real
 * HTML text (never shrunk SVG axis text), so nothing overlaps or
 * needs a hover at 320–430px. All numbers come from real attempts /
 * evaluations / profile stats; with no attempts an honest empty
 * state explains what will appear — no fabricated preview numbers.
 * Styling: `.an2-*` block in src/polish.css (loaded after index.css).
 */

const SUBJECT_COLORS = ['#7c3aed', '#4f46e5', '#db2777', '#f59e0b', '#0891b2', '#94a3b8'];

/** True once scrolled into view (charts animate in once). */
function useInView<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.08 },
    );
    io.observe(el);
    const fallback = window.setTimeout(() => setInView(true), 1400);
    return () => {
      io.disconnect();
      window.clearTimeout(fallback);
    };
  }, []);
  return { ref, inView };
}

const ChartCard: React.FC<{
  title: string;
  subtitle: string;
  badge?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, badge, children }) => (
  <section className="an2-card">
    <div className="an2-card-head">
      <div className="min-w-0">
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {badge && <span className="an2-badge">{badge}</span>}
    </div>
    <div className="an2-card-body">{children}</div>
  </section>
);

export const AnalyticsView: React.FC = () => {
  const { user, stats, attempts, evaluations, setView, launchQuizPreset } = useApp();
  const uid = user?.uid || 'guest';
  const { ref: rootRef, inView } = useInView<HTMLDivElement>();
  const [selectedPoint, setSelectedPoint] = useState<number | null>(null);
  const [donutHover, setDonutHover] = useState<number | null>(null);

  const recs = useMemo(() => buildPersonalizedRecommendations(attempts), [attempts]);
  const hasData = attempts.length > 0;

  /* ---- subject mastery: top 5 subjects + honest "Other" aggregate ---- */
  const subjects = useMemo(() => {
    const map = new Map<
      string,
      { subject: string; correct: number; total: number; xp: number; quizzes: number }
    >();
    for (const a of attempts) {
      const prev =
        map.get(a.subjectName) ??
        { subject: a.subjectName, correct: 0, total: 0, xp: 0, quizzes: 0 };
      prev.correct += a.correctCount;
      prev.total += a.totalQuestions;
      prev.xp += a.xpEarned;
      prev.quizzes += 1;
      map.set(a.subjectName, prev);
    }
    const sorted = Array.from(map.values()).sort((a, b) => b.total - a.total);
    const rows = sorted.slice(0, 5);
    if (sorted.length > 5) {
      const rest = sorted.slice(5);
      rows.push({
        subject: `Other (${rest.length} subjects)`,
        correct: rest.reduce((s, r) => s + r.correct, 0),
        total: rest.reduce((s, r) => s + r.total, 0),
        xp: rest.reduce((s, r) => s + r.xp, 0),
        quizzes: rest.reduce((s, r) => s + r.quizzes, 0),
      });
    }
    const totalQuestions = rows.reduce((s, r) => s + r.total, 0);
    return rows.map((r, i) => ({
      ...r,
      accuracy: r.total > 0 ? Math.round((r.correct / r.total) * 100) : 0,
      share: totalQuestions > 0 ? Math.round((r.total / totalQuestions) * 100) : 0,
      color: SUBJECT_COLORS[i % SUBJECT_COLORS.length],
    }));
  }, [attempts]);

  /* ---- accuracy trend: last 6 sessions, chronological ---- */
  const trendData = useMemo(
    () =>
      [...attempts]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .slice(-6)
        .map((a, idx) => ({
          session: idx + 1,
          date: new Date(a.createdAt).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
          }),
          subject: a.subjectName,
          accuracy: a.accuracy,
          xpEarned: a.xpEarned,
        })),
    [attempts],
  );
  const activePoint =
    trendData[selectedPoint ?? trendData.length - 1] ?? null;
  const trendPoints = trendData.map((d, i) => ({
    ...d,
    x: trendData.length === 1 ? 50 : 7 + (i / (trendData.length - 1)) * 86,
    y: 88 - (Math.min(100, Math.max(0, d.accuracy)) / 100) * 76,
  }));

  /* ---- weekly study: last 7 days (UTC keys, as before) ---- */
  const weeklyData = useMemo(() => {
    const days: Array<{
      label: string;
      dateLabel: string;
      key: string;
      xp: number;
      minutes: number;
      quizzes: number;
      isToday: boolean;
    }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      days.push({
        label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        dateLabel: d.toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          timeZone: 'UTC',
        }),
        key: d.toISOString().slice(0, 10),
        xp: 0,
        minutes: 0,
        quizzes: 0,
        isToday: i === 0,
      });
    }
    for (const a of attempts) {
      const slot = days.find((d) => d.key === a.createdAt.slice(0, 10));
      if (slot) {
        slot.xp += a.xpEarned;
        slot.minutes += Math.max(1, Math.round(a.durationSeconds / 60));
        slot.quizzes += 1;
      }
    }
    return days;
  }, [attempts]);
  const weekMax = Math.max(1, ...weeklyData.map((d) => d.xp));
  const weekTotalXp = weeklyData.reduce((s, d) => s + d.xp, 0);
  const weekTotalMinutes = weeklyData.reduce((s, d) => s + d.minutes, 0);
  const weekQuizzes = weeklyData.reduce((s, d) => s + d.quizzes, 0);

  const releasedAssignments = useMemo(
    () => evaluations.filter((e) => e.studentId === uid && e.status === 'approved_released'),
    [evaluations, uid],
  );
  const avgAssignmentPct =
    releasedAssignments.length === 0
      ? 0
      : Math.round(
          releasedAssignments.reduce(
            (acc, e) => acc + (e.totalMax > 0 ? (e.totalAwarded / e.totalMax) * 100 : 0),
            0,
          ) / releasedAssignments.length,
        );

  /* ---- donut + ring geometry ---- */
  const donutR = 72;
  const donutC = 2 * Math.PI * donutR;
  let donutOffset = 0;
  const donutSegments = subjects.map((r) => {
    const share = r.share / 100;
    const seg = {
      ...r,
      dash: Math.max(0, share * donutC - (subjects.length > 1 ? 4 : 0)),
      offset: donutOffset,
    };
    donutOffset += share * donutC;
    return seg;
  });
  const ringR = 64;
  const ringC = 2 * Math.PI * ringR;
  const ringPct = Math.min(100, Math.max(0, Math.round(stats.levelProgress)));

  const kpis = [
    {
      label: 'Accuracy',
      value: hasData || stats.questionsAttempted > 0 ? `${stats.accuracy}%` : '—',
      sub: `${stats.correctAnswers} of ${stats.questionsAttempted} correct`,
      icon: Target,
    },
    {
      label: 'Assignments',
      value: releasedAssignments.length ? `${avgAssignmentPct}%` : '—',
      sub: releasedAssignments.length
        ? `avg of ${releasedAssignments.length} released`
        : 'No released scores yet',
      icon: Sparkles,
    },
    {
      label: 'Study time',
      value: `${stats.totalStudyMinutes} min`,
      sub: `${stats.quizzesCompleted} quizzes done`,
      icon: Clock3,
    },
    {
      label: 'Perfect scores',
      value: `${stats.perfectScores}`,
      sub: `${stats.streak}-day streak`,
      icon: Trophy,
    },
  ];

  return (
    <div ref={rootRef} className={`an2-view${inView ? ' is-inview' : ''}`}>
      {/* Data-lab banner: deep indigo, grid + chart art (polish.css). */}
      <div className="an2-banner">
        <div className="an2-banner-art" aria-hidden="true">
          {[34, 52, 42, 68, 58, 84, 96].map((h, i) => (
            <span key={i} style={{ height: `${h}%` }} />
          ))}
        </div>
        <p className="an2-eyebrow">Data lab</p>
        <h1>Performance Analytics</h1>
        <p className="an2-banner-sub">
          Your real quiz accuracy, study time and subject mastery — four clear charts, nothing
          made up.
        </p>
        <div className="an2-banner-chips">
          <span>Level {stats.level} · {stats.levelTitle}</span>
          <span>
            <Flame className="h-3.5 w-3.5" aria-hidden="true" /> {stats.streak}-day streak
          </span>
          <span>{stats.totalXp} total XP</span>
        </div>
      </div>

      {/* Summary KPIs */}
      <section className="an2-kpi-grid" aria-label="Summary">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="an2-kpi">
            <div className="an2-kpi-top">
              <p>{kpi.label}</p>
              <span className="an2-kpi-icon" aria-hidden="true">
                <kpi.icon className="h-4 w-4" />
              </span>
            </div>
            <p className="an2-kpi-value">{kpi.value}</p>
            <p className="an2-kpi-sub">{kpi.sub}</p>
          </div>
        ))}
      </section>

      {!hasData ? (
        <section className="an2-card an2-empty">
          <span className="an2-empty-icon" aria-hidden="true">
            <BarChart3 className="h-7 w-7" />
          </span>
          <h2>No analytics data yet</h2>
          <p>
            Complete your first quiz and this page fills with your real numbers. We never
            fabricate statistics.
          </p>
          <ul className="an2-empty-list">
            <li>Weekly XP bars</li>
            <li>Accuracy trend</li>
            <li>Subject mastery</li>
            <li>Level progress ring</li>
          </ul>
          <button type="button" onClick={() => setView('quizzes')} className="btn-theme an2-cta">
            Take Your First Quiz
          </button>
        </section>
      ) : (
        <>
          {/* 1 — Weekly bars */}
          <ChartCard
            title="Weekly Study"
            subtitle="XP earned each day, last 7 days"
            badge={`${weekTotalXp} XP · ${weekTotalMinutes} min`}
          >
            <div
              className="an2-bars"
              role="img"
              aria-label={`Weekly XP. ${weeklyData
                .map((d) => `${d.dateLabel}: ${d.xp} XP, ${d.minutes} minutes`)
                .join('. ')}`}
            >
              {weeklyData.map((d, i) => (
                <div key={d.key} className="an2-bar-col" title={`${d.dateLabel}: ${d.xp} XP · ${d.minutes} min · ${d.quizzes} ${d.quizzes === 1 ? 'quiz' : 'quizzes'}`}>
                  <span className={`an2-bar-value${d.xp === 0 ? ' is-zero' : ''}`}>{d.xp}</span>
                  <div className="an2-bar-track">
                    <span
                      className={`an2-bar${d.isToday ? ' is-today' : ''}`}
                      style={
                        {
                          '--bar-h': `${d.xp === 0 ? 0 : Math.max(7, (d.xp / weekMax) * 100)}%`,
                          '--bar-delay': `${i * 60}ms`,
                        } as React.CSSProperties
                      }
                    />
                  </div>
                  <span className={`an2-bar-day${d.isToday ? ' is-today' : ''}`}>
                    {d.isToday ? 'Today' : d.label}
                  </span>
                  <span className="an2-bar-min">{d.minutes > 0 ? `${d.minutes}m` : '—'}</span>
                </div>
              ))}
            </div>
            <p className="an2-note">
              Number on each bar = XP that day · below the day = study minutes.
              {weekQuizzes === 0
                ? ' No quizzes in the last 7 days — your older sessions are in the charts below.'
                : ` ${weekQuizzes} ${weekQuizzes === 1 ? 'quiz' : 'quizzes'} this week.`}
            </p>
          </ChartCard>

          {/* 2 — Accuracy line */}
          <ChartCard
            title="Accuracy Trend"
            subtitle={`Last ${trendData.length} quiz ${trendData.length === 1 ? 'session' : 'sessions'}, oldest to newest`}
            badge={activePoint ? `Latest ${trendData[trendData.length - 1].accuracy}%` : undefined}
          >
            <div className="an2-trend">
              <div className="an2-trend-y" aria-hidden="true">
                <span style={{ top: '12%' }}>100%</span>
                <span style={{ top: '50%' }}>50%</span>
                <span style={{ top: '88%' }}>0%</span>
              </div>
              <div className="an2-trend-plot">
                {[12, 50, 88].map((top) => (
                  <span key={top} className="an2-trend-grid" style={{ top: `${top}%` }} aria-hidden="true" />
                ))}
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="an2-area" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.38" />
                      <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.03" />
                    </linearGradient>
                  </defs>
                  {trendPoints.length > 1 && (
                    <>
                      <polygon
                        fill="url(#an2-area)"
                        points={`${trendPoints.map((p) => `${p.x},${p.y}`).join(' ')} ${trendPoints[trendPoints.length - 1].x},88 ${trendPoints[0].x},88`}
                      />
                      <polyline
                        className="an2-trend-line"
                        fill="none"
                        points={trendPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                      />
                    </>
                  )}
                </svg>
                {trendPoints.map((p, i) => (
                  <button
                    key={p.session}
                    type="button"
                    className={`an2-point${(selectedPoint ?? trendPoints.length - 1) === i ? ' is-active' : ''}`}
                    style={{ left: `${p.x}%`, top: `${p.y}%` }}
                    onClick={() => setSelectedPoint(i)}
                    aria-label={`Session ${p.session}, ${p.date}, ${p.subject}: ${p.accuracy}% accuracy, plus ${p.xpEarned} XP`}
                    aria-pressed={(selectedPoint ?? trendPoints.length - 1) === i}
                  >
                    <span
                      className={`an2-point-value${
                        (i % 2 === 1 || p.accuracy >= 88) && p.accuracy > 18 ? ' is-below' : ''
                      }`}
                    >
                      {p.accuracy}%
                    </span>
                    <span className="an2-point-dot" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <div className="an2-trend-x" aria-hidden="true">
                {trendPoints.map((p) => (
                  <span key={p.session} style={{ left: `${p.x}%` }}>
                    #{p.session}
                  </span>
                ))}
              </div>
            </div>
            {activePoint && (
              <p className="an2-trend-detail" aria-live="polite">
                <strong>
                  #{activePoint.session} · {activePoint.date} · {activePoint.subject}
                </strong>
                <span>
                  {activePoint.accuracy}% accuracy · +{activePoint.xpEarned} XP — tap a dot for
                  another session
                </span>
              </p>
            )}
          </ChartCard>

          {/* 3 + 4 — Donut and XP ring (stacked on phones) */}
          <div className="an2-duo">
            <ChartCard
              title="Subject Mastery"
              subtitle="Ring share = questions attempted · % = accuracy"
            >
              <div className="an2-donut-wrap">
                <div
                  className="an2-donut"
                  role="img"
                  aria-label={`Subject mastery. Overall accuracy ${stats.accuracy}%. ${subjects
                    .map((s) => `${s.subject} ${s.accuracy}%`)
                    .join(', ')}.`}
                >
                  <svg viewBox="0 0 180 180" aria-hidden="true">
                    <circle className="an2-donut-track" cx="90" cy="90" r={donutR} />
                    {donutSegments.map((seg, i) => (
                      <circle
                        key={seg.subject}
                        className="an2-donut-seg"
                        cx="90"
                        cy="90"
                        r={donutR}
                        stroke={seg.color}
                        strokeDasharray={`${seg.dash} ${donutC - seg.dash}`}
                        strokeDashoffset={-seg.offset}
                        style={{ opacity: donutHover === null || donutHover === i ? 1 : 0.25 }}
                        onMouseEnter={() => setDonutHover(i)}
                        onMouseLeave={() => setDonutHover(null)}
                      >
                        <title>{`${seg.subject}: ${seg.accuracy}% (${seg.correct}/${seg.total})`}</title>
                      </circle>
                    ))}
                  </svg>
                  <div className="an2-donut-centre">
                    <span className="an2-donut-pct">
                      {donutHover !== null && subjects[donutHover]
                        ? `${subjects[donutHover].accuracy}%`
                        : `${stats.accuracy}%`}
                    </span>
                    <span className="an2-donut-label">
                      {donutHover !== null && subjects[donutHover]
                        ? subjects[donutHover].subject
                        : 'overall accuracy'}
                    </span>
                  </div>
                </div>
                <ul className="an2-subjects">
                  {subjects.map((s, i) => (
                    <li
                      key={s.subject}
                      onMouseEnter={() => setDonutHover(i)}
                      onMouseLeave={() => setDonutHover(null)}
                    >
                      <div className="an2-subject-top">
                        <span className="an2-subject-name">
                          <i style={{ background: s.color }} aria-hidden="true" />
                          {s.subject}
                        </span>
                        <strong>{s.accuracy}%</strong>
                      </div>
                      <div className="an2-subject-bar" aria-hidden="true">
                        <span
                          style={
                            {
                              '--subject-w': `${s.accuracy}%`,
                              '--subject-delay': `${i * 80}ms`,
                              background: s.color,
                            } as React.CSSProperties
                          }
                        />
                      </div>
                      <p>
                        {s.correct}/{s.total} correct · {s.share}% of questions · {s.xp} XP
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </ChartCard>

            <ChartCard
              title="Level Progress"
              subtitle={
                stats.xpToNext > 0
                  ? `${stats.xpToNext} XP to Level ${stats.level + 1}`
                  : 'Top level reached'
              }
              badge={`${stats.totalXp} XP`}
            >
              <div className="an2-level">
                <div
                  className="an2-ring"
                  role="img"
                  aria-label={`Level ${stats.level}, ${stats.levelTitle}. ${ringPct}% of the way to the next level.`}
                >
                  <svg viewBox="0 0 160 160" aria-hidden="true">
                    <defs>
                      <linearGradient id="an2-ring-grad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#a78bfa" />
                        <stop offset="55%" stopColor="#7c3aed" />
                        <stop offset="100%" stopColor="#06b6d4" />
                      </linearGradient>
                    </defs>
                    <circle className="an2-ring-track" cx="80" cy="80" r={ringR} />
                    <circle
                      className="an2-ring-value"
                      cx="80"
                      cy="80"
                      r={ringR}
                      stroke="url(#an2-ring-grad)"
                      strokeDasharray={ringC}
                      style={
                        {
                          '--ring-c': ringC,
                          '--ring-offset': ringC * (1 - ringPct / 100),
                        } as React.CSSProperties
                      }
                    />
                  </svg>
                  <div className="an2-ring-centre">
                    <span className="an2-ring-level">Lv {stats.level}</span>
                    <span className="an2-ring-pct">{ringPct}%</span>
                  </div>
                </div>
                <p className="an2-level-title">{stats.levelTitle}</p>
                <dl className="an2-level-stats">
                  <div>
                    <dt>Total XP</dt>
                    <dd>{stats.totalXp}</dd>
                  </div>
                  <div>
                    <dt>This week</dt>
                    <dd>{stats.weeklyXp} XP</dd>
                  </div>
                  <div>
                    <dt>Streak</dt>
                    <dd>{stats.streak} days</dd>
                  </div>
                  <div>
                    <dt>Badges</dt>
                    <dd>{stats.unlockedBadges.length}</dd>
                  </div>
                  <div>
                    <dt>Flashcards</dt>
                    <dd>{stats.cardsLearned} learned</dd>
                  </div>
                  <div>
                    <dt>Quizzes</dt>
                    <dd>{stats.quizzesCompleted} done</dd>
                  </div>
                </dl>
              </div>
            </ChartCard>
          </div>
        </>
      )}

      {recs.allTopics.length > 0 && (
        <section className="an2-card">
          <div className="an2-card-head">
            <div className="min-w-0">
              <h2>Practice Next</h2>
              <p>Strong and weak topics from your real attempts</p>
            </div>
          </div>
          <div className="an2-recs">
            {recs.allTopics.map((t) => (
              <div key={`${t.subjectId}-${t.topic}`} className="an2-rec">
                <div className="min-w-0">
                  <p className="an2-rec-topic">
                    {t.topic} <span>· {t.subjectName}</span>
                  </p>
                  <p className="an2-rec-reason">{t.reason}</p>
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
                  className="an2-rec-btn"
                >
                  Practice · {t.recommendedDifficulty}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
