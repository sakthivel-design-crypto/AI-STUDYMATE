import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { getLevelForXp } from '../utils/gamification';
import { getStoredProfilePhoto, initialsForName } from '../utils/profilePhoto';

/**
 * Shareable progress card (AI StudyMate v7, part B).
 *
 * Renders a colourful 1200x630 PNG on a canvas (level / XP / streak / badges)
 * that the student can download or share via the Web Share API.
 *
 * Mount anywhere, e.g. Dashboard or Achievements:
 *   import ProgressShareCard from './components/ProgressShareCard';
 *   <ProgressShareCard name={profile?.displayName} level={stats.level}
 *     xp={stats.totalXp} streak={stats.streak} badges={stats.unlockedBadges} />
 *
 * Every prop is optional. When props are absent, sensible defaults are read
 * from localStorage (guest quiz XP, focus minutes, stored profile photo).
 */

export interface ProgressShareCardProps {
  name?: string;
  level?: number;
  xp?: number;
  streak?: number;
  /** Badge count, or badge titles/ids (count + first few titles are shown). */
  badges?: number | string[];
}

const APP_URL = 'https://ai-studymate-henna.vercel.app';
const CARD_W = 1200;
const CARD_H = 630;

interface ResolvedProgress {
  name: string;
  level: number;
  levelTitle: string;
  xp: number;
  streak: number;
  badgeCount: number;
  badgeTitles: string[];
  focusMinutes: number;
}

function readLocalDefaults(): { xp: number; streak: number; focusMinutes: number } {
  let xp = 0;
  let streak = 0;
  let focusMinutes = 0;
  try {
    const raw = localStorage.getItem('studymate_guest_state_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as {
        attempts?: Array<{ xpEarned?: number }>;
        dailyRecords?: Array<{ dateKey?: string }>;
      };
      if (Array.isArray(parsed.attempts)) {
        xp = parsed.attempts.reduce(
          (sum, a) => sum + (Number.isFinite(a?.xpEarned) ? Number(a.xpEarned) : 0),
          0
        );
      }
      if (Array.isArray(parsed.dailyRecords)) {
        // Consecutive-day streak ending today/yesterday from daily records.
        const days = new Set(
          parsed.dailyRecords.map((r) => r?.dateKey).filter(Boolean) as string[]
        );
        const cursor = new Date();
        const key = (d: Date) =>
          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
            d.getDate()
          ).padStart(2, '0')}`;
        if (!days.has(key(cursor))) cursor.setDate(cursor.getDate() - 1);
        while (days.has(key(cursor))) {
          streak += 1;
          cursor.setDate(cursor.getDate() - 1);
        }
      }
    }
    const focus = Number(localStorage.getItem('studymate-focus-minutes'));
    if (Number.isFinite(focus) && focus > 0) focusMinutes = Math.floor(focus);
  } catch {
    // Defaults stay at zero — the card still renders.
  }
  return { xp, streak, focusMinutes };
}

function resolveProgress(props: ProgressShareCardProps): ResolvedProgress {
  const defaults = readLocalDefaults();
  const xp = Math.max(0, Math.floor(props.xp ?? defaults.xp) || 0);
  const levelInfo = getLevelForXp(xp);
  const level = Math.max(1, Math.floor(props.level ?? levelInfo.current.level) || 1);
  const badgeTitles = Array.isArray(props.badges)
    ? props.badges.map((b) => String(b).replace(/_/g, ' ')).slice(0, 4)
    : [];
  const badgeCount = Array.isArray(props.badges)
    ? props.badges.length
    : Math.max(0, Math.floor(props.badges ?? 0) || 0);
  return {
    name: (props.name || 'Student').trim() || 'Student',
    level,
    levelTitle: levelInfo.current.title,
    xp,
    streak: Math.max(0, Math.floor(props.streak ?? defaults.streak) || 0),
    badgeCount,
    badgeTitles,
    focusMinutes: defaults.focusMinutes,
  };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCard(
  canvas: HTMLCanvasElement,
  progress: ResolvedProgress,
  photo: HTMLImageElement | null
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Gradient backdrop: deep indigo -> violet -> pink, with a teal glow.
  const bg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bg.addColorStop(0, '#0b1020');
  bg.addColorStop(0.45, '#312e81');
  bg.addColorStop(0.78, '#7c3aed');
  bg.addColorStop(1, '#db2777');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const glow = ctx.createRadialGradient(1020, 90, 20, 1020, 90, 420);
  glow.addColorStop(0, 'rgba(45,212,191,0.55)');
  glow.addColorStop(1, 'rgba(45,212,191,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Decorative translucent circles / rings.
  const circles: Array<[number, number, number, string]> = [
    [1080, 520, 170, 'rgba(255,255,255,0.08)'],
    [90, 560, 130, 'rgba(255,255,255,0.07)'],
    [640, -60, 150, 'rgba(165,180,252,0.16)'],
    [1150, 180, 70, 'rgba(251,191,36,0.20)'],
  ];
  for (const [x, y, r, fill] of circles) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  ctx.textBaseline = 'alphabetic';

  // App name + tagline.
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText('AI StudyMate', 64, 92);
  ctx.font = '600 24px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText('My learning progress', 64, 130);

  // Avatar (stored profile photo, else initials disc).
  const avatarCx = 150;
  const avatarCy = 262;
  const avatarR = 72;
  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
  ctx.clip();
  if (photo) {
    ctx.drawImage(photo, avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
  } else {
    const disc = ctx.createLinearGradient(
      avatarCx - avatarR,
      avatarCy - avatarR,
      avatarCx + avatarR,
      avatarCy + avatarR
    );
    disc.addColorStop(0, '#38bdf8');
    disc.addColorStop(1, '#2563eb');
    ctx.fillStyle = disc;
    ctx.fillRect(avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 58px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(initialsForName(progress.name), avatarCx, avatarCy + 21);
    ctx.textAlign = 'left';
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.stroke();

  // Name + level title.
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 52px system-ui, -apple-system, "Segoe UI", sans-serif';
  const displayName =
    progress.name.length > 24 ? `${progress.name.slice(0, 23)}…` : progress.name;
  ctx.fillText(displayName, 256, 252);
  ctx.font = '600 28px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(`Level ${progress.level} · ${progress.levelTitle}`, 256, 296);

  // Stat tiles.
  const stats: Array<{ label: string; value: string; accent: string }> = [
    { label: 'TOTAL XP', value: progress.xp.toLocaleString('en-IN'), accent: '#fbbf24' },
    {
      label: 'DAY STREAK',
      value: `${progress.streak} 🔥`,
      accent: '#fb923c',
    },
    { label: 'BADGES', value: String(progress.badgeCount), accent: '#34d399' },
    {
      label: 'FOCUS MINUTES',
      value: String(progress.focusMinutes),
      accent: '#38bdf8',
    },
  ];
  const tileW = 252;
  const tileH = 128;
  const tileY = 392;
  stats.forEach((stat, i) => {
    const x = 64 + i * (tileW + 22);
    roundRect(ctx, x, tileY, tileW, tileH, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.stroke();
    ctx.fillStyle = stat.accent;
    ctx.fillRect(x + 24, tileY + 24, 44, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 46px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(stat.value, x + 24, tileY + 84);
    ctx.font = '700 19px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(stat.label, x + 24, tileY + 112);
  });

  // Badge titles (when provided) + live link footer.
  ctx.font = '600 23px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  if (progress.badgeTitles.length > 0) {
    const line = `🏆 ${progress.badgeTitles.join('  ·  ')}`;
    ctx.fillText(line.length > 78 ? `${line.slice(0, 77)}…` : line, 64, 566);
  }
  ctx.font = '700 25px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillStyle = '#a5f3fc';
  ctx.fillText(`Learn with me: ${APP_URL}`, 64, 602);
}

const ProgressShareCard: React.FC<ProgressShareCardProps> = (props) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const progress = useMemo(
    () => resolveProgress(props),
    // Re-resolve when any displayed prop changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.name, props.level, props.xp, props.streak, props.badges]
  );

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawCard(canvas, progress, null);
    const photoUrl = getStoredProfilePhoto();
    if (!photoUrl) return;
    const img = new Image();
    img.onload = () => {
      if (canvasRef.current) drawCard(canvasRef.current, progress, img);
    };
    img.src = photoUrl;
  }, [progress]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const canvasToBlob = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        resolve(null);
        return;
      }
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
  }, []);

  const handleDownload = useCallback(async () => {
    setBusy(true);
    try {
      const blob = await canvasToBlob();
      if (!blob) {
        setStatus('Could not create the card image on this device.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'ai-studymate-progress.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatus('Progress card downloaded — share it anywhere!');
    } finally {
      setBusy(false);
    }
  }, [canvasToBlob]);

  const handleShare = useCallback(async () => {
    setBusy(true);
    try {
      const blob = await canvasToBlob();
      const file = blob
        ? new File([blob], 'ai-studymate-progress.png', { type: 'image/png' })
        : null;
      const shareData: ShareData = {
        title: 'My AI StudyMate progress',
        text: `I reached Level ${progress.level} with ${progress.xp.toLocaleString()} XP on AI StudyMate! Learn with me: ${APP_URL}`,
        url: APP_URL,
        ...(file ? { files: [file] } : {}),
      };
      if (navigator.share && (!file || navigator.canShare?.(shareData))) {
        await navigator.share(shareData);
        setStatus('Shared — keep the streak going!');
        return;
      }
      // No Web Share (or file sharing unsupported): fall back to download.
      setStatus('Sharing is not supported here, so the card was downloaded instead.');
      await handleDownload();
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setStatus('Sharing did not finish. Try Download instead.');
      }
    } finally {
      setBusy(false);
    }
  }, [canvasToBlob, handleDownload, progress.level, progress.xp]);

  return (
    <section
      aria-label="Share your progress"
      className="card-theme card-3d w-full max-w-xl mx-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6"
    >
      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
        Share your progress
      </h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Level {progress.level} · {progress.xp.toLocaleString()} XP · {progress.streak}-day
        streak · {progress.badgeCount} badges — download or share your card.
      </p>

      <canvas
        ref={canvasRef}
        width={CARD_W}
        height={CARD_H}
        role="img"
        aria-label={`Progress card for ${progress.name}: level ${progress.level}, ${progress.xp} XP, ${progress.streak} day streak, ${progress.badgeCount} badges`}
        className="mt-4 w-full h-auto rounded-2xl shadow-xl ring-1 ring-black/10 dark:ring-white/10"
      />

      <div className="mt-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={busy}
          className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl btn-theme px-5 text-sm font-bold text-white shadow-lg transition-transform hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Download PNG
        </button>
        <button
          type="button"
          onClick={() => void handleShare()}
          disabled={busy}
          className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 dark:border-slate-700 px-5 text-sm font-bold text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
          Share
        </button>
      </div>
      <p aria-live="polite" className="mt-3 min-h-[1.25rem] text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400">
        {status}
      </p>
    </section>
  );
};

export default ProgressShareCard;
