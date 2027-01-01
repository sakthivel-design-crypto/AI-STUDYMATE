import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Bookmark,
  BookOpen,
  Bot,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Camera,
  Check,
  CircleHelp,
  Clapperboard,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Crown,
  FerrisWheel,
  FileText,
  Flame,
  Gift,
  GraduationCap,
  IdCard,
  Layers,
  Library,
  Lightbulb,
  MessageCircle,
  NotebookPen,
  Pencil,
  Play,
  Presentation,
  Rocket,
  Share2,
  Sparkles,
  Star,
  Sunrise,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { AppView } from '../types';

import heroWorkspaceImg from '../assets/images/hero_study_workspace_1798216541823.jpg';
import heroGlassStudyImg from '../assets/images/hero_3d_glass_study_1798620426013.jpg';
import tutorImg from '../assets/images/icon_3d_ai_tutor_1798623657776.jpg';
import youtubeImg from '../assets/images/icon_3d_youtube_learning_1798623656608.jpg';
import quizImg from '../assets/images/icon_3d_quiz_flashcards_1798623657719.jpg';
import mindmapImg from '../assets/images/icon_3d_mindmap_flow_1798623658336.jpg';
import subjectScienceImg from '../assets/images/subject_3d_science_1798620438670.jpg';
/* v10 section-related 3D backgrounds (generated for the sections whose
   art was previously an unrelated reused image). */
import bgDocumentsImg from '../assets/images/bg_documents.jpg';
import bgPlannerImg from '../assets/images/bg_planner.jpg';
import bgTeacherImg from '../assets/images/bg_teacher.jpg';
import bgAchievementsImg from '../assets/images/bg_achievements.jpg';

/**
 * SectionArtBackground v10 — FULL-SCREEN realistic 3D animated background
 * for every section (landing included), fixed behind the whole app shell.
 *
 * Each view owns:
 *  - a realistic 3D study image filling the viewport (object-cover),
 *  - section-RELATED art for every view (v10: documents=floating
 *    folders/files, planner/timetable=3D calendar+clock, teacher=
 *    classroom board, achievements/leaderboard=trophy podium, plus
 *    related crops of those scenes for assignments/evaluation/
 *    analytics/profile/photo-doubt); older pale-blue art is hue-rotated
 *    toward the section colour, new vivid art stays near-natural
 *    (`natural`), both with a light matching gradient grade,
 *  - slow Ken Burns zoom/pan (transform only), floating glow/blink orbs,
 *    sparkle dots and glossy section icon tiles at the edges,
 *  - a readability veil (bright in light mode, deep in dark mode) so
 *    headings, sidebar, topbar, bottom nav and glass cards stay crisp.
 *
 * Section changes crossfade: the previous layer fades out under the new
 * one. Decorative only — aria-hidden, pointer-events-none, clipped, and
 * fully static under prefers-reduced-motion (see index.css).
 */

interface SectionBg {
  image: string;
  /** [primary, secondary, tertiary] saturated palette for the section. */
  colors: [string, string, string];
  /** Degrees to hue-rotate the pale-blue source art into the palette. */
  hue: number;
  /** object-position crop focus (mobile cover crop keeps the subject). */
  position: string;
  /** Vivid true-colour art: keep saturation near-natural (no 1.9x blow-out). */
  natural?: boolean;
  icons: LucideIcon[];
}

const SECTION_BG: Record<AppView, SectionBg> = {
  landing: {
    image: heroWorkspaceImg,
    colors: ['#2563eb', '#7c3aed', '#ec4899'],
    hue: 15,
    position: '50% 42%',
    icons: [BookOpen, Sparkles, GraduationCap, Rocket],
  },
  dashboard: {
    image: heroGlassStudyImg,
    colors: ['#2563eb', '#7c3aed', '#f59e0b'],
    hue: 10,
    position: '50% 40%',
    icons: [Sunrise, BookOpen, Rocket, Target],
  },
  learning: {
    image: heroWorkspaceImg,
    colors: ['#0d9488', '#0891b2', '#2563eb'],
    hue: -18,
    position: '50% 45%',
    icons: [BookOpen, Library, Bookmark, Sparkles],
  },
  documents: {
    image: bgDocumentsImg,
    colors: ['#7c3aed', '#db2777', '#4f46e5'],
    hue: 0,
    position: '50% 42%',
    icons: [FileText, BookOpen, Layers, Sparkles],
    natural: true,
  },
  subjects: {
    image: subjectScienceImg,
    colors: ['#059669', '#0d9488', '#65a30d'],
    hue: -48,
    position: '50% 42%',
    icons: [Library, BookOpen, GraduationCap, Lightbulb],
  },
  youtube: {
    image: youtubeImg,
    colors: ['#e11d48', '#f97316', '#db2777'],
    hue: 148,
    position: '50% 42%',
    icons: [Play, Clapperboard, Sparkles, Target],
  },
  notes: {
    image: mindmapImg,
    colors: ['#16a34a', '#84cc16', '#0d9488'],
    hue: -62,
    position: '50% 42%',
    icons: [NotebookPen, Pencil, Lightbulb, Sparkles],
  },
  tutor: {
    image: tutorImg,
    colors: ['#0891b2', '#2563eb', '#06b6d4'],
    hue: -12,
    position: '50% 42%',
    icons: [Bot, Sparkles, MessageCircle, Bot],
  },
  assignments: {
    image: bgPlannerImg,
    colors: ['#ea580c', '#f59e0b', '#dc2626'],
    hue: 26,
    position: '84% 45%',
    icons: [ClipboardList, Check, ClipboardCheck, Clock],
    natural: true,
  },
  evaluation: {
    image: bgDocumentsImg,
    colors: ['#e11d48', '#dc2626', '#f43f5e'],
    hue: -24,
    position: '80% 38%',
    icons: [ClipboardCheck, Award, FileText, Star],
    natural: true,
  },
  quizzes: {
    image: quizImg,
    colors: ['#d97706', '#ea580c', '#f59e0b'],
    hue: -158,
    position: '50% 42%',
    icons: [CircleHelp, Target, Star, Trophy],
  },
  flashcards: {
    image: quizImg,
    colors: ['#c026d3', '#7c3aed', '#db2777'],
    hue: 108,
    position: '68% 36%',
    icons: [Layers, Sparkles, BookOpen, Star],
  },
  planner: {
    image: bgPlannerImg,
    colors: ['#4f46e5', '#2563eb', '#7c3aed'],
    hue: 0,
    position: '50% 42%',
    icons: [CalendarDays, Clock, Target, Check],
    natural: true,
  },
  analytics: {
    // v13 "data lab": deep indigo/violet + cyan. polish.css darkens and
    // indigo-grades this scene and overlays a subtle chart grid/glow.
    image: bgTeacherImg,
    colors: ['#7c3aed', '#4f46e5', '#06b6d4'],
    hue: 38,
    position: '60% 36%',
    icons: [BarChart3, TrendingUp, Target, Sparkles],
    natural: true,
  },
  teacher: {
    image: bgTeacherImg,
    colors: ['#0d9488', '#059669', '#0891b2'],
    hue: 0,
    position: '50% 42%',
    icons: [GraduationCap, Presentation, BookOpen, Lightbulb],
    natural: true,
  },
  achievements: {
    image: bgAchievementsImg,
    colors: ['#ca8a04', '#f59e0b', '#ea580c'],
    hue: 0,
    position: '42% 42%',
    icons: [Trophy, Award, Star, Crown],
    natural: true,
  },
  daily: {
    image: heroWorkspaceImg,
    colors: ['#f59e0b', '#ea580c', '#eab308'],
    hue: -150,
    position: '30% 35%',
    icons: [Flame, Target, Sunrise, Star],
  },
  leaderboard: {
    image: bgAchievementsImg,
    colors: ['#d97706', '#ca8a04', '#f97316'],
    hue: -16,
    position: '24% 45%',
    icons: [Crown, Trophy, Star, BarChart3],
    natural: true,
  },
  profile: {
    image: bgTeacherImg,
    colors: ['#2563eb', '#0891b2', '#0f766e'],
    hue: 18,
    position: '10% 42%',
    icons: [UserRound, BookOpen, GraduationCap, Star],
    natural: true,
  },
  // v9 "More Tools" sections — reuse existing 3D art with own colour grades.
  'photo-doubt': {
    image: bgDocumentsImg,
    colors: ['#0891b2', '#0d9488', '#22d3ee'],
    hue: -28,
    position: '76% 66%',
    icons: [Camera, Sparkles, Lightbulb, CircleHelp],
    natural: true,
  },
  'spin-learn': {
    image: quizImg,
    colors: ['#db2777', '#f59e0b', '#7c3aed'],
    hue: 96,
    position: '42% 40%',
    icons: [FerrisWheel, Gift, Sparkles, Star],
  },
  'focus-timer': {
    image: bgPlannerImg,
    colors: ['#0f766e', '#14b8a6', '#0891b2'],
    hue: -34,
    position: '74% 34%',
    icons: [Timer, Clock, Target, Check],
    natural: true,
  },
  'exam-countdown': {
    image: bgPlannerImg,
    colors: ['#dc2626', '#ea580c', '#f59e0b'],
    hue: 20,
    position: '30% 38%',
    icons: [CalendarClock, Clock, Target, GraduationCap],
    natural: true,
  },
  'progress-card': {
    image: bgAchievementsImg,
    colors: ['#2563eb', '#db2777', '#f59e0b'],
    hue: 22,
    position: '84% 34%',
    icons: [IdCard, Share2, Trophy, Star],
    natural: true,
  },
  timetable: {
    image: bgPlannerImg,
    colors: ['#4f46e5', '#0891b2', '#0d9488'],
    hue: -14,
    position: '22% 40%',
    icons: [CalendarRange, CalendarDays, Clock, Check],
    natural: true,
  },
};

/** Glossy tile placements: [left, top, sizePx, rotateDeg, delaySec, desktopOnly] */
const TILE_SPOTS: Array<[string, string, number, number, number, boolean]> = [
  ['89%', '13%', 62, 9, -2.2, false],
  ['93%', '60%', 50, -7, -4.1, false],
  ['3%', '74%', 54, 8, -1.4, true],
  ['72%', '87%', 44, -11, -3.3, true],
];

/** Blink sparkle dots: [left, top, sizePx, delaySec] */
const SPARKS: Array<[string, string, number, number]> = [
  ['12%', '18%', 7, 0],
  ['84%', '26%', 6, -1.3],
  ['66%', '10%', 5, -2.6],
  ['22%', '82%', 6, -0.7],
  ['94%', '44%', 5, -3.4],
  ['44%', '92%', 7, -1.9],
  ['6%', '52%', 5, -2.1],
  ['36%', '8%', 6, -0.4],
  ['58%', '68%', 5, -3.0],
  ['78%', '84%', 7, -1.6],
  ['30%', '38%', 4, -2.8],
  ['90%', '72%', 5, -0.9],
];

/** Twinkling ✦ stars across the full screen: [left, top, fontPx, delaySec, desktopOnly] */
const STARS: Array<[string, string, number, number, boolean]> = [
  ['8%', '12%', 20, 0, false],
  ['26%', '6%', 14, -1.1, false],
  ['48%', '14%', 17, -2.2, true],
  ['72%', '8%', 21, -0.6, false],
  ['92%', '18%', 15, -1.8, false],
  ['14%', '40%', 13, -2.7, true],
  ['88%', '48%', 19, -0.3, false],
  ['5%', '68%', 17, -1.5, false],
  ['34%', '88%', 14, -2.4, true],
  ['62%', '92%', 20, -0.9, false],
  ['82%', '78%', 13, -3.1, true],
  ['52%', '34%', 12, -1.9, true],
];

const BgLayer: React.FC<{ view: AppView; leaving: boolean }> = ({ view, leaving }) => {
  const bg = SECTION_BG[view];
  const [c1, c2, c3] = bg.colors;
  const palette = [c1, c2, c3];
  // Alternate Ken Burns direction per section so neighbours drift apart.
  const kbClass =
    Object.keys(SECTION_BG).indexOf(view) % 2 === 0 ? 'section-bg-img-a' : 'section-bg-img-b';

  return (
    <div
      data-section-bg={view}
      className={`section-bg-layer${leaving ? ' is-leaving' : ' is-active'}`}
      style={
        {
          '--art-1': c1,
          '--art-2': c2,
          '--art-3': c3,
          '--bg-hue': `${bg.hue}deg`,
        } as React.CSSProperties
      }
    >
      <img decoding="async"
        src={bg.image}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`section-bg-img ${kbClass}`}
        style={
          {
            objectPosition: bg.position,
            ...(bg.natural ? { '--bg-sat': '1.14' } : null),
          } as React.CSSProperties
        }
      />
      {/* Section-colour grade wash over the 3D scene. */}
      <div className="section-bg-grade" />
      {/* Shining light sweep travelling across the whole scene. */}
      <div className="section-bg-shine" />
      {/* Rotating 3D rings (rotateX tilt + spin) at the edges. */}
      <span className="section-bg-ring3d section-bg-ring3d-a" />
      <span className="section-bg-ring3d section-bg-ring3d-b" />
      {/* Orbiting glossy orbs circling a tilted 3D orbit. */}
      <span className="section-bg-orbit section-bg-orbit-a">
        <span className="section-bg-orbit-orb" />
      </span>
      <span className="section-bg-orbit section-bg-orbit-b">
        <span className="section-bg-orbit-orb" />
      </span>
      {/* Floating glow / blink orbs in the section palette. */}
      <span className="section-bg-orb section-bg-orb-a" />
      <span className="section-bg-orb section-bg-orb-b" />
      <span className="section-bg-orb section-bg-orb-c" />
      {SPARKS.map(([left, top, size, delay], i) => (
        <span
          key={`spark-${i}`}
          className="section-bg-spark"
          style={{
            left,
            top,
            width: size,
            height: size,
            animationDelay: `${delay}s`,
            background: palette[i % 3],
            boxShadow: `0 0 ${size * 2.4}px ${size * 0.7}px ${palette[i % 3]}`,
          }}
        />
      ))}
      {STARS.map(([left, top, size, delay, desktopOnly], i) => (
        <span
          key={`star-${i}`}
          className={`section-bg-star${desktopOnly ? ' section-bg-star-desktop' : ''}`}
          style={{
            left,
            top,
            fontSize: size,
            animationDelay: `${delay}s`,
            color: i % 4 === 3 ? '#f59e0b' : palette[i % 3],
          }}
        >
          ✦
        </span>
      ))}
      {/* Glossy floating 3D icon tiles for the section, at the edges. */}
      {TILE_SPOTS.map(([left, top, size, rotate, delay, desktopOnly], i) => {
        const Icon = bg.icons[i % bg.icons.length];
        const from = palette[i % 3];
        const to = palette[(i + 1) % 3];
        return (
          <span
            key={`tile-${i}`}
            className={`section-art-tile${desktopOnly ? ' section-art-tile-desktop' : ''}`}
            style={
              {
                left,
                top,
                width: size,
                height: size,
                '--art-rot': `${rotate}deg`,
                animationDelay: `${delay}s`,
                backgroundImage: `radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, ${from}, ${to})`,
              } as React.CSSProperties
            }
          >
            <Icon
              style={{ width: size * 0.46, height: size * 0.46 }}
              strokeWidth={2.1}
              aria-hidden="true"
            />
          </span>
        );
      })}
      {/* Readability veil: headings/cards/nav stay crisp over the scene. */}
      <div className="section-bg-veil" />
    </div>
  );
};

interface Layer {
  view: AppView;
  id: number;
}

export const SectionArtBackground: React.FC<{ view: AppView }> = ({ view }) => {
  const idRef = useRef(0);
  const [layers, setLayers] = useState<Layer[]>([{ view, id: 0 }]);

  // Crossfade on section change: keep the outgoing layer under the new
  // one for the fade, then drop it.
  useEffect(() => {
    setLayers((prev) => {
      if (prev[prev.length - 1]?.view === view) return prev;
      idRef.current += 1;
      return [...prev.slice(-1), { view, id: idRef.current }];
    });
    const timer = window.setTimeout(() => {
      setLayers((prev) => (prev.length > 1 ? prev.slice(-1) : prev));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [view]);

  return (
    <div aria-hidden="true" className="section-bg">
      {layers.map((layer, i) => (
        <BgLayer key={layer.id} view={layer.view} leaving={i < layers.length - 1} />
      ))}
    </div>
  );
};

export default SectionArtBackground;
