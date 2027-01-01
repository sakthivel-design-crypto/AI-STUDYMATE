import React from 'react';
import type { AppView } from '../types';

/**
 * SectionScene — a distinct, hand-built animated SVG "scene" for every
 * section (student reading, Black Panther robot, bookshelf, folders flying,
 * notebook writing, exam timer, clipboard ticking, calendar flipping,
 * chart rising, trophy podium…). Scenes sit inside each section banner
 * (right side, decorative, pointer-events none) and blink/glow/float.
 * Motion is transform/opacity only and stops under prefers-reduced-motion
 * (see index.css .scene-* rules).
 */

type SceneView = Exclude<AppView, 'landing'>;

/* ---------- shared bits ---------- */

const Sparkles: React.FC<{ points: Array<[number, number, string, number]> }> = ({ points }) => (
  <g aria-hidden="true">
    {points.map(([x, y, fill, d], i) => (
      <path
        key={i}
        className="scene-blink"
        style={{ animationDelay: `${d}s` }}
        d={`M${x} ${y - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z`}
        fill={fill}
      />
    ))}
  </g>
);

const GlowDots: React.FC<{ points: Array<[number, number, string, number]> }> = ({ points }) => (
  <g aria-hidden="true">
    {points.map(([x, y, fill, d], i) => (
      <circle key={i} className="scene-glow" style={{ animationDelay: `${d}s` }} cx={x} cy={y} r={4.5} fill={fill} />
    ))}
  </g>
);

/** Cute student character (head, hair, body, arms) at x,y (feet level). */
const Student: React.FC<{ x: number; y: number; shirt: string; hair?: string; skin?: string; flip?: boolean }> = ({
  x, y, shirt, hair = '#1f2430', skin = '#f2c49b', flip = false,
}) => (
  <g transform={`translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}`} className="scene-bob">
    <ellipse cx="0" cy="2" rx="26" ry="5" fill="#0f172a" opacity="0.18" />
    <path d="M-17 0v-34a17 15 0 0 1 34 0V0z" fill={shirt} />
    <path d="M-17-30l-13 16 7 6 10-12zM17-30l13 16-7 6-10-12z" fill={shirt} opacity="0.85" />
    <circle cx="0" cy="-52" r="17" fill={skin} />
    <path d="M-17-54a17 17 0 0 1 34 0l-3-9a20 14 0 0 0-28 0z" fill={hair} />
    <circle className="scene-eye" cx="-6" cy="-50" r="2.1" fill="#1f2430" />
    <circle className="scene-eye" cx="6" cy="-50" r="2.1" fill="#1f2430" />
    <path d="M-5-42q5 4 10 0" stroke="#b4632a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <circle cx="-11" cy="-44" r="3.4" fill="#fb7185" opacity="0.55" />
    <circle cx="11" cy="-44" r="3.4" fill="#fb7185" opacity="0.55" />
  </g>
);

/** Open book with flipping page. */
const OpenBook: React.FC<{ x: number; y: number; cover: string; scale?: number }> = ({ x, y, cover, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`} className="scene-float">
    <ellipse cx="0" cy="34" rx="52" ry="7" fill="#0f172a" opacity="0.18" />
    <path d="M0-16C-18-28-42-31-58-25v52c16-6 40-3 58 9 18-12 42-15 58-9v-52c-16-6-40-3-58 9z" fill={cover} />
    <path d="M0-9c-16-11-36-14-50-9v40c14-5 34-2 50 8z" fill="#ffffff" />
    <path d="M0-9c16-11 36-14 50-9v40c-14-5-34-2-50 8z" fill="#fdf6ff" />
    <path className="scene-page" d="M0-9c14-10 30-13 42-10v38c-12-4-28-1-42 8z" fill="#ffffff" opacity="0.9" />
    <path d="M-42-8c10-3 22-2 34 3M-42 3c10-3 22-2 34 3M-42 14c8-2 18-2 28 2" stroke="#93c5fd" strokeWidth="4" strokeLinecap="round" fill="none" />
    <path d="M8-5c12-5 24-6 34-3M8 6c12-5 24-6 34-3" stroke="#f9a8d4" strokeWidth="4" strokeLinecap="round" fill="none" />
    <path d="M0-9v39" stroke="#c4b5fd" strokeWidth="3" strokeLinecap="round" />
  </g>
);

/** Black Panther robot mascot: blinking glowing eyes, waving arm, antenna blink. */
export const PantherRobot: React.FC<{ x?: number; y?: number; scale?: number; body?: string }> = ({
  x = 0, y = 0, scale = 1, body = '#111827',
}) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`} className="scene-bob">
    <ellipse cx="0" cy="46" rx="34" ry="6" fill="#0f172a" opacity="0.25" />
    {/* tail */}
    <path className="scene-tail" d="M24 34q30 2 26-24" stroke={body} strokeWidth="7" fill="none" strokeLinecap="round" />
    <circle className="scene-glow" cx="50" cy="8" r="5" fill="#22d3ee" />
    {/* body */}
    <rect x="-26" y="2" width="52" height="44" rx="16" fill={body} />
    <rect x="-26" y="2" width="52" height="20" rx="10" fill="#ffffff" opacity="0.14" />
    <circle className="scene-glow" cx="0" cy="24" r="9" fill="#22d3ee" />
    <path d="M-4 24l3 3 6-7" stroke="#083344" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    {/* arms */}
    <path d="M-26 12l-16 18 8 7 14-16z" fill={body} />
    <g className="scene-wave">
      <path d="M26 10l18-20 8 7-16 20z" fill={body} />
      <circle cx="48" cy="-14" r="8" fill={body} />
      <circle cx="48" cy="-14" r="3.5" fill="#22d3ee" className="scene-glow" />
    </g>
    {/* head with panther ears */}
    <path d="M-30-34l-6-18 18 8zM30-34l6-18-18 8z" fill={body} />
    <path d="M-29-38l-3-9 9 4zM29-38l3-9-9 4z" fill="#22d3ee" opacity="0.85" />
    <rect x="-34" y="-46" width="68" height="52" rx="20" fill={body} />
    <rect x="-34" y="-46" width="68" height="24" rx="12" fill="#ffffff" opacity="0.16" />
    <rect x="-27" y="-36" width="54" height="32" rx="14" fill="#020617" />
    <ellipse className="scene-eye scene-glow" cx="-13" cy="-21" rx="6" ry="7" fill="#22d3ee" />
    <ellipse className="scene-eye scene-glow" cx="13" cy="-21" rx="6" ry="7" fill="#22d3ee" />
    <circle cx="-11" cy="-24" r="2" fill="#ffffff" />
    <circle cx="15" cy="-24" r="2" fill="#ffffff" />
    <path d="M-7-9q7 5 14 0" stroke="#22d3ee" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    {/* antenna */}
    <path d="M0-46v-12" stroke={body} strokeWidth="5" strokeLinecap="round" />
    <circle className="scene-blink" cx="0" cy="-63" r="6" fill="#f59e0b" />
  </g>
);

const MiniRobot: React.FC<{ x: number; y: number; s: number; c: string; d: number }> = ({ x, y, s, c, d }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} className="scene-float" style={{ animationDelay: `${d}s` }}>
    <rect x="-20" y="-18" width="40" height="34" rx="11" fill={c} />
    <rect x="-20" y="-18" width="40" height="15" rx="8" fill="#ffffff" opacity="0.25" />
    <circle className="scene-eye" cx="-8" cy="-2" r="3.4" fill="#ffffff" />
    <circle className="scene-eye" cx="8" cy="-2" r="3.4" fill="#ffffff" />
    <path d="M-6 8q6 4 12 0" stroke="#ffffff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <path d="M0-18v-9" stroke={c} strokeWidth="4" strokeLinecap="round" />
    <circle className="scene-blink" cx="0" cy="-31" r="4.5" fill="#fde68a" />
    <rect x="-13" y="16" width="26" height="14" rx="6" fill={c} opacity="0.85" />
  </g>
);

const Folder: React.FC<{ x: number; y: number; c: string; s?: number; d?: number }> = ({ x, y, c, s = 1, d = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} className="scene-float" style={{ animationDelay: `${d}s` }}>
    <path d="M-34-16h24l8 9h36v38a6 6 0 0 1-6 6h-56a6 6 0 0 1-6-6z" fill={c} />
    <path d="M-34-4h68v35a6 6 0 0 1-6 6h-56a6 6 0 0 1-6-6z" fill="#ffffff" opacity="0.28" />
    <rect x="-22" y="8" width="44" height="7" rx="3.5" fill="#ffffff" opacity="0.75" />
  </g>
);

const DocSheet: React.FC<{ x: number; y: number; c: string; r?: number; d?: number; s?: number }> = ({ x, y, c, r = 0, d = 0, s = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} className="scene-float" style={{ animationDelay: `${d}s` }}>
    <rect x="-24" y="-32" width="48" height="64" rx="7" fill="#ffffff" />
    <path d="M10-32h7a7 7 0 0 1 7 7v7z" fill={c} opacity="0.55" />
    <rect x="-16" y="-20" width="26" height="7" rx="3.5" fill={c} />
    <path d="M-16-4h32M-16 7h32M-16 18h20" stroke="#cbd5e1" strokeWidth="5" strokeLinecap="round" />
  </g>
);

const Trophy: React.FC<{ x: number; y: number; s?: number }> = ({ x, y, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} className="scene-bob">
    <path d="M-26-38h52v10a26 24 0 0 1-52 0z" fill="#f59e0b" />
    <path d="M-26-38h52v8h-52z" fill="#fde68a" />
    <path d="M-26-32c-18-2-20 20-2 24M26-32c18-2 20 20 2 24" stroke="#d97706" strokeWidth="7" fill="none" strokeLinecap="round" />
    <path className="scene-blink" d="M0-32l3.4 7 7.6 1-5.5 5.3 1.3 7.6L0-15l-6.8 3.9 1.3-7.6L-11-24l7.6-1z" fill="#fff7ed" />
    <path d="M-6-4h12l3 18h-18z" fill="#d97706" />
    <rect x="-22" y="14" width="44" height="10" rx="4" fill="#92400e" />
  </g>
);

/* ---------- scenes ---------- */

const SCENES: Record<SceneView, React.ReactNode> = {
  dashboard: (
    <>
      <circle className="scene-glow" cx="268" cy="42" r="26" fill="#fbbf24" />
      <circle cx="268" cy="42" r="38" fill="#fde68a" opacity="0.35" className="scene-pulse-ring" />
      <path d="M0 168q80-34 170-14t170 6v30H0z" fill="#1d4ed8" opacity="0.35" />
      <Student x={96} y={150} shirt="#2563eb" />
      <OpenBook x={168} y={118} cover="#7c3aed" scale={0.95} />
      <g className="scene-float" style={{ animationDelay: '-2s' }}>
        <rect x="238" y="92" width="62" height="44" rx="12" fill="#ffffff" opacity="0.95" />
        <path d="M250 122l12-14 10 8 16-18" stroke="#059669" strokeWidth="5" fill="none" strokeLinecap="round" className="scene-draw" />
        <circle className="scene-blink" cx="288" cy="98" r="5" fill="#f59e0b" />
      </g>
      <Sparkles points={[[40, 44, '#fde68a', 0], [196, 36, '#ffffff', 0.7], [310, 140, '#f9a8d4', 1.3]]} />
    </>
  ),
  learning: (
    <>
      <circle className="scene-glow" cx="286" cy="40" r="20" fill="#fde68a" />
      <path d="M286 60v54M262 132h48" stroke="#92400e" strokeWidth="7" strokeLinecap="round" />
      <path d="M262 62h48l-9-26h-30z" fill="#f59e0b" />
      <Student x={92} y={152} shirt="#0d9488" />
      <Student x={238} y={152} shirt="#db2777" hair="#3b2314" flip />
      <OpenBook x={165} y={112} cover="#0d9488" scale={1.15} />
      <g fontFamily="Sora, sans-serif" fontWeight="800">
        <text className="scene-float" x="38" y="52" fontSize="24" fill="#ffffff">Aa</text>
        <text className="scene-float" style={{ animationDelay: '-1.6s' }} x="128" y="40" fontSize="26" fill="#fde68a">∑</text>
        <text className="scene-float" style={{ animationDelay: '-3s' }} x="206" y="56" fontSize="22" fill="#a5f3fc">?</text>
      </g>
      <Sparkles points={[[66, 96, '#ffffff', 0.4], [300, 150, '#fde68a', 1.1], [170, 158, '#f9a8d4', 0]]} />
    </>
  ),
  documents: (
    <>
      <DocSheet x={70} y={66} c="#7c3aed" r={-12} d={0} />
      <DocSheet x={132} y={48} c="#db2777" r={8} d={-1.8} s={0.9} />
      <DocSheet x={262} y={58} c="#2563eb" r={14} d={-3.2} />
      <path d="M96 118q60-34 96 4" stroke="#ffffff" strokeWidth="4" strokeDasharray="2 10" strokeLinecap="round" fill="none" className="scene-dash-move" />
      <Folder x={178} y={128} c="#f59e0b" s={1.35} />
      <g className="scene-bob">
        <circle cx="178" cy="86" r="19" fill="#7c3aed" />
        <path d="M178 96V76M168 85l10-10 10 10" stroke="#ffffff" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <GlowDots points={[[36, 140, '#f9a8d4', 0], [312, 128, '#fde68a', 0.8], [226, 30, '#ffffff', 1.5]]} />
    </>
  ),
  subjects: (
    <>
      {[0, 1].map((row) => (
        <g key={row}>
          <rect x="34" y={86 + row * 66} width="272" height="10" rx="5" fill="#92400e" />
          {['#059669', '#2563eb', '#db2777', '#f59e0b', '#7c3aed', '#0891b2', '#dc2626', '#65a30d'].map((c, i) => (
            <g key={i} className={i % 3 === row ? 'scene-book-pop' : undefined} style={{ animationDelay: `${i * 0.35}s` }}>
              <rect x={48 + i * 32} y={38 + row * 66 + (i % 2) * 5} width="24" height={48 - (i % 2) * 5} rx="4" fill={c} />
              <rect x={52 + i * 32} y={48 + row * 66 + (i % 2) * 5} width="16" height="5" rx="2.5" fill="#ffffff" opacity="0.8" />
            </g>
          ))}
        </g>
      ))}
      <g fontFamily="Sora, sans-serif" fontWeight="800">
        <text className="scene-blink" x="158" y="30" fontSize="20" fill="#ffffff">π  ∑  Aa  ⚗</text>
      </g>
      <Sparkles points={[[28, 30, '#fde68a', 0], [312, 36, '#ffffff', 0.9]]} />
    </>
  ),
  youtube: (
    <>
      <g className="scene-float">
        <rect x="52" y="30" width="196" height="118" rx="18" fill="#111827" />
        <rect x="62" y="40" width="176" height="84" rx="12" fill="#e11d48" />
        <rect x="62" y="40" width="176" height="42" rx="12" fill="#ffffff" opacity="0.18" />
        <circle className="scene-pulse-ring" cx="150" cy="82" r="30" fill="#ffffff" opacity="0.35" />
        <circle cx="150" cy="82" r="24" fill="#ffffff" />
        <path d="M142 68l22 14-22 14z" fill="#e11d48" />
        <rect x="62" y="132" width="176" height="7" rx="3.5" fill="#374151" />
        <rect className="scene-progress" x="62" y="132" width="176" height="7" rx="3.5" fill="#fb7185" />
      </g>
      <g className="scene-scroll-lines">
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x="262" y={44 + i * 30} width="52" height="9" rx="4.5" fill="#ffffff" opacity={0.95 - i * 0.18} />
            <rect x="262" y={58 + i * 30} width="36" height="7" rx="3.5" fill="#fecdd3" opacity={0.9 - i * 0.15} />
          </g>
        ))}
      </g>
      <Sparkles points={[[34, 158, '#fde68a', 0.5], [306, 164, '#ffffff', 1.2]]} />
    </>
  ),
  notes: (
    <>
      <g className="scene-float">
        <rect x="86" y="22" width="150" height="146" rx="14" fill="#ffffff" />
        <rect x="86" y="22" width="150" height="146" rx="14" fill="none" stroke="#bbf7d0" strokeWidth="3" />
        <path d="M112 22v146" stroke="#fda4af" strokeWidth="3" />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} className="scene-write" style={{ animationDelay: `${i * 0.55}s` }}
            d={`M124 ${52 + i * 24}h${88 - (i % 3) * 18}`} stroke={i === 0 ? '#16a34a' : '#94a3b8'} strokeWidth={i === 0 ? 7 : 5} strokeLinecap="round" />
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <circle key={i} cx="96" cy={40 + i * 22} r="4.5" fill="#16a34a" opacity="0.7" />
        ))}
      </g>
      <g className="scene-pencil">
        <path d="M252 128l44-58 16 12-44 58-20 6z" fill="#f59e0b" />
        <path d="M296 70l16 12-8 10-16-12z" fill="#fda4af" />
        <path d="M252 128l-4 20 20-6z" fill="#1f2430" />
      </g>
      <g className="scene-float" style={{ animationDelay: '-2.4s' }}>
        <rect x="30" y="104" width="52" height="52" rx="8" fill="#fde68a" transform="rotate(-8 56 130)" />
        <path d="M42 124h28M42 138h20" stroke="#b45309" strokeWidth="4" strokeLinecap="round" />
      </g>
      <Sparkles points={[[52, 44, '#ffffff', 0.3], [300, 40, '#bbf7d0', 1]]} />
    </>
  ),
  tutor: (
    <>
      {/* circuit background */}
      <g stroke="#22d3ee" strokeWidth="2.5" opacity="0.5" fill="none">
        <path d="M10 40h70l18 18h60M330 30h-64l-20 20h-52M14 156h84l16-16h54M326 160h-78l-18-18h-44" />
      </g>
      <GlowDots points={[[10, 40, '#22d3ee', 0], [330, 30, '#f59e0b', 0.6], [14, 156, '#f59e0b', 1.1], [326, 160, '#22d3ee', 0.3]]} />
      <MiniRobot x={52} y={86} s={0.95} c="#0891b2" d={-1} />
      <MiniRobot x={292} y={80} s={0.85} c="#7c3aed" d={-2.6} />
      <MiniRobot x={282} y={142} s={0.62} c="#db2777" d={-4} />
      <PantherRobot x={168} y={104} scale={1.12} />
      <g className="scene-float" style={{ animationDelay: '-1.4s' }}>
        <rect x="216" y="18" width="86" height="40" rx="14" fill="#ffffff" />
        <path d="M238 58l-4 14 20-14z" fill="#ffffff" />
        <text x="259" y="44" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="800" fontSize="15" fill="#0e7490">Ask me!</text>
      </g>
      <Sparkles points={[[96, 34, '#fde68a', 0.2], [128, 160, '#ffffff', 1.4]]} />
    </>
  ),
  assignments: (
    <>
      <g className="scene-float">
        <rect x="104" y="18" width="132" height="152" rx="16" fill="#ffffff" />
        <rect x="140" y="8" width="60" height="26" rx="10" fill="#ea580c" />
        <circle cx="170" cy="21" r="6" fill="#ffffff" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x="124" y={52 + i * 28} width="20" height="20" rx="6" fill={i < 3 ? '#16a34a' : '#e2e8f0'} />
            {i < 3 && (
              <path className="scene-tick" style={{ animationDelay: `${i * 0.7}s` }}
                d={`M129 ${62 + i * 28}l4 4 7-8`} stroke="#ffffff" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            )}
            <rect x="154" y={58 + i * 28} width={62 - i * 8} height="8" rx="4" fill="#cbd5e1" />
          </g>
        ))}
      </g>
      <g className="scene-bob">
        <circle cx="272" cy="128" r="34" fill="#ffffff" />
        <circle cx="272" cy="128" r="34" fill="none" stroke="#ea580c" strokeWidth="7" />
        <path className="scene-clock-min" d="M272 128V106" stroke="#1f2430" strokeWidth="5" strokeLinecap="round" />
        <path d="M272 128l14 8" stroke="#ea580c" strokeWidth="5" strokeLinecap="round" />
        <circle cx="272" cy="128" r="4.5" fill="#1f2430" />
      </g>
      <Student x={58} y={158} shirt="#ea580c" />
      <Sparkles points={[[306, 42, '#fde68a', 0.4], [44, 44, '#ffffff', 1.2]]} />
    </>
  ),
  evaluation: (
    <>
      <g className="scene-float">
        <rect x="96" y="16" width="140" height="154" rx="14" fill="#ffffff" />
        <rect x="96" y="16" width="140" height="34" rx="14" fill="#e11d48" />
        <text x="166" y="39" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="800" fontSize="15" fill="#ffffff">REPORT</text>
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x="114" y={66 + i * 26} width="66" height="8" rx="4" fill="#cbd5e1" />
            <rect x="192" y={62 + i * 26} width="28" height="16" rx="8" fill={['#16a34a', '#f59e0b', '#2563eb'][i]} />
          </g>
        ))}
        <path d="M114 152h70" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" />
      </g>
      <g className="scene-stamp">
        <circle cx="258" cy="118" r="40" fill="#ffffff" opacity="0.92" />
        <circle cx="258" cy="118" r="40" fill="none" stroke="#16a34a" strokeWidth="6" strokeDasharray="7 6" />
        <text x="258" y="134" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="900" fontSize="42" fill="#16a34a">A+</text>
      </g>
      <Student x={56} y={158} shirt="#e11d48" />
      <Sparkles points={[[308, 44, '#fde68a', 0], [40, 52, '#ffffff', 0.9]]} />
    </>
  ),
  quizzes: (
    <>
      <g className="scene-float">
        <rect x="66" y="26" width="170" height="128" rx="18" fill="#ffffff" />
        <circle cx="98" cy="58" r="17" fill="#d97706" />
        <text x="98" y="66" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="900" fontSize="20" fill="#ffffff">?</text>
        <rect x="124" y="48" width="88" height="10" rx="5" fill="#1f2430" opacity="0.8" />
        <rect x="124" y="64" width="60" height="8" rx="4" fill="#cbd5e1" />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x="86" y={88 + i * 22} width="130" height="17" rx="8.5" fill={i === 1 ? '#dcfce7' : '#f1f5f9'} />
            <circle cx="98" cy={96.5 + i * 22} r="6" fill={i === 1 ? '#16a34a' : '#cbd5e1'} />
            {i === 1 && <path className="scene-tick" d="M94.5 96.5l2.5 2.5 4.5-5" stroke="#ffffff" strokeWidth="2.4" fill="none" strokeLinecap="round" />}
            <rect x="112" y={93 + i * 22} width={70 - i * 14} height="7" rx="3.5" fill="#94a3b8" />
          </g>
        ))}
      </g>
      <g className="scene-bob">
        <circle cx="282" cy="62" r="36" fill="#ffffff" />
        <circle cx="282" cy="62" r="36" fill="none" stroke="#d97706" strokeWidth="8" />
        <path className="scene-clock-min" d="M282 62V40" stroke="#1f2430" strokeWidth="5" strokeLinecap="round" />
        <path d="M282 62l15 9" stroke="#dc2626" strokeWidth="5" strokeLinecap="round" />
        <circle className="scene-blink" cx="282" cy="62" r="5" fill="#dc2626" />
      </g>
      <g className="scene-spin-slow">
        <circle cx="286" cy="140" r="26" fill="#ffffff" />
        <circle cx="286" cy="140" r="19" fill="#f59e0b" />
        <circle cx="286" cy="140" r="11" fill="#ffffff" />
        <circle className="scene-glow" cx="286" cy="140" r="5" fill="#dc2626" />
      </g>
      <Sparkles points={[[36, 44, '#fde68a', 0.2], [40, 150, '#ffffff', 1.1]]} />
    </>
  ),
  flashcards: (
    <>
      {[
        { x: 92, c: '#c026d3', label: 'Q', r: -10, d: 0 },
        { x: 170, c: '#2563eb', label: 'A', r: 0, d: -1.6 },
        { x: 248, c: '#059669', label: '?', r: 10, d: -3.1 },
      ].map((card) => (
        <g key={card.label} transform={`translate(${card.x} 96) rotate(${card.r})`} className="scene-card-flip" style={{ animationDelay: `${card.d}s` }}>
          <rect x="-42" y="-58" width="84" height="116" rx="16" fill={card.c} />
          <rect x="-42" y="-58" width="84" height="52" rx="16" fill="#ffffff" opacity="0.22" />
          <circle cx="0" cy="-16" r="21" fill="#ffffff" opacity="0.95" />
          <text x="0" y="-8" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="900" fontSize="24" fill={card.c}>{card.label}</text>
          <rect x="-26" y="18" width="52" height="8" rx="4" fill="#ffffff" opacity="0.85" />
          <rect x="-18" y="34" width="36" height="8" rx="4" fill="#ffffff" opacity="0.6" />
        </g>
      ))}
      <Sparkles points={[[36, 36, '#fde68a', 0], [306, 40, '#ffffff', 0.8], [170, 172, '#f9a8d4', 1.4]]} />
    </>
  ),
  planner: (
    <>
      <g className="scene-float">
        <rect x="70" y="30" width="170" height="128" rx="16" fill="#ffffff" />
        <rect x="70" y="30" width="170" height="36" rx="16" fill="#4f46e5" />
        <circle cx="104" cy="30" r="8" fill="#312e81" /><circle cx="206" cy="30" r="8" fill="#312e81" />
        <text x="155" y="55" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="800" fontSize="16" fill="#ffffff">STUDY PLAN</text>
        {[0, 1, 2].map((r) =>
          [0, 1, 2, 3, 4].map((c) => (
            <rect key={`${r}-${c}`} className={(r + c) % 3 === 0 ? 'scene-blink' : undefined}
              style={{ animationDelay: `${(r * 5 + c) * 0.22}s` }}
              x={86 + c * 30} y={80 + r * 26} width="22" height="18" rx="6"
              fill={['#c7d2fe', '#a5f3fc', '#fde68a', '#fbcfe8'][(r + c) % 4]} />
          )),
        )}
      </g>
      <path className="scene-page" d="M240 44c14-6 30-6 44 0v104c-14-6-30-6-44 0z" fill="#e0e7ff" opacity="0.9" />
      <g className="scene-bob">
        <circle cx="288" cy="140" r="30" fill="#ffffff" />
        <circle cx="288" cy="140" r="30" fill="none" stroke="#4f46e5" strokeWidth="7" />
        <path className="scene-clock-min" d="M288 140v-19" stroke="#1f2430" strokeWidth="5" strokeLinecap="round" />
        <path d="M288 140l12 7" stroke="#db2777" strokeWidth="5" strokeLinecap="round" />
      </g>
      <Sparkles points={[[38, 52, '#fde68a', 0.4], [316, 52, '#ffffff', 1.2]]} />
    </>
  ),
  analytics: (
    <>
      <path d="M44 158h256" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.8" />
      {[52, 86, 70, 118, 142].map((h, i) => (
        <rect key={i} className="scene-bar" style={{ animationDelay: `${i * 0.3}s` }}
          x={62 + i * 48} y={158 - h} width="34" height={h} rx="9"
          fill={['#9333ea', '#db2777', '#2563eb', '#059669', '#f59e0b'][i]} />
      ))}
      <path className="scene-draw" d="M70 118l48-26 48 16 48-42 62-34" stroke="#ffffff" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M252 26l26 4-6 25z" fill="#fde68a" className="scene-blink" />
      <Trophy x={300} y={128} s={0.72} />
      <GlowDots points={[[70, 118, '#ffffff', 0], [166, 108, '#fde68a', 0.7], [262, 40, '#ffffff', 1.3]]} />
    </>
  ),
  teacher: (
    <>
      <g>
        <rect x="52" y="24" width="220" height="112" rx="14" fill="#134e4a" />
        <rect x="52" y="24" width="220" height="112" rx="14" fill="none" stroke="#92400e" strokeWidth="8" />
        <path className="scene-write" d="M76 58h110" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" />
        <path className="scene-write" style={{ animationDelay: '0.6s' }} d="M76 84h76" stroke="#a7f3d0" strokeWidth="6" strokeLinecap="round" />
        <path className="scene-write" style={{ animationDelay: '1.2s' }} d="M76 110h92" stroke="#fde68a" strokeWidth="6" strokeLinecap="round" />
        <text x="222" y="72" fontFamily="Sora, sans-serif" fontWeight="900" fontSize="30" fill="#ffffff">A+</text>
        <circle className="scene-blink" cx="238" cy="106" r="9" fill="#f59e0b" />
      </g>
      <Student x={66} y={172} shirt="#0d9488" />
      <Student x={162} y={172} shirt="#f59e0b" hair="#3b2314" />
      <Student x={258} y={172} shirt="#db2777" flip />
      <Sparkles points={[[306, 36, '#fde68a', 0.5]]} />
    </>
  ),
  achievements: (
    <>
      <g className="scene-rays">
        {Array.from({ length: 12 }).map((_, i) => (
          <path key={i} d="M170 88L162 8h16z" fill="#fde68a" opacity="0.5" transform={`rotate(${i * 30} 170 88)`} />
        ))}
      </g>
      <Trophy x={170} y={92} s={1.25} />
      <g>
        <rect x="66" y="138" width="64" height="34" rx="8" fill="#94a3b8" />
        <rect x="138" y="122" width="64" height="50" rx="8" fill="#f59e0b" />
        <rect x="210" y="146" width="64" height="26" rx="8" fill="#b45309" />
        <text x="170" y="156" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="900" fontSize="24" fill="#ffffff">1</text>
        <text x="98" y="162" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="900" fontSize="19" fill="#ffffff">2</text>
        <text x="242" y="166" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="900" fontSize="17" fill="#ffffff">3</text>
      </g>
      {[[52, 40, '#db2777'], [96, 22, '#2563eb'], [248, 26, '#059669'], [296, 58, '#7c3aed'], [40, 104, '#f59e0b'], [306, 118, '#e11d48']].map(([x, y, c], i) => (
        <rect key={i} className="scene-confetti" style={{ animationDelay: `${i * 0.4}s` }} x={x as number} y={y as number} width="10" height="6" rx="2" fill={c as string} />
      ))}
    </>
  ),
  daily: (
    <>
      <circle className="scene-glow" cx="170" cy="96" r="44" fill="#fbbf24" />
      <circle cx="170" cy="96" r="60" fill="#fde68a" opacity="0.35" className="scene-pulse-ring" />
      <path d="M170 62c14 20 26 30 26 48a26 26 0 1 1-52 0c0-12 7-20 13-29 3 7 7 10 12 12-2-12-1-22 1-31z" fill="#ea580c" className="scene-flame" />
      <path d="M170 96c7 9 12 14 12 22a12 12 0 1 1-24 0c0-8 6-13 12-22z" fill="#fde68a" className="scene-flame" />
      <path d="M0 172q85-30 170-12t170 4v26H0z" fill="#9a3412" opacity="0.4" />
      <Student x={66} y={164} shirt="#f59e0b" />
      <Trophy x={278} y={132} s={0.8} />
      <Sparkles points={[[110, 36, '#ffffff', 0], [238, 40, '#fde68a', 0.8]]} />
    </>
  ),
  leaderboard: (
    <>
      <g className="scene-bob">
        <path d="M126 66l14-34 20 24 18-38 18 38 20-24 14 34z" fill="#f59e0b" />
        <rect x="126" y="66" width="104" height="18" rx="8" fill="#d97706" />
        <circle className="scene-blink" cx="178" cy="44" r="8" fill="#e11d48" />
        <circle cx="140" cy="60" r="6" fill="#2563eb" /><circle cx="216" cy="60" r="6" fill="#059669" />
      </g>
      <Student x={178} y={168} shirt="#d97706" />
      <Trophy x={74} y={126} s={0.9} />
      <Trophy x={284} y={126} s={0.9} />
      {[[46, 44, '#db2777'], [310, 40, '#2563eb'], [96, 24, '#059669'], [262, 22, '#7c3aed']].map(([x, y, c], i) => (
        <rect key={i} className="scene-confetti" style={{ animationDelay: `${i * 0.5}s` }} x={x as number} y={y as number} width="10" height="6" rx="2" fill={c as string} />
      ))}
      <Sparkles points={[[128, 110, '#fde68a', 0.3], [232, 112, '#ffffff', 1]]} />
    </>
  ),
  profile: (
    <>
      <g className="scene-float">
        <circle cx="150" cy="84" r="58" fill="#ffffff" opacity="0.95" />
        <circle cx="150" cy="84" r="58" fill="none" stroke="#2dd4bf" strokeWidth="7" strokeDasharray="10 8" className="scene-spin-slow" />
        <circle cx="150" cy="66" r="24" fill="#f2c49b" />
        <path d="M126 62a24 24 0 0 1 48 0l-4-13a28 19 0 0 0-40 0z" fill="#1f2430" />
        <circle className="scene-eye" cx="141" cy="66" r="2.6" fill="#1f2430" />
        <circle className="scene-eye" cx="159" cy="66" r="2.6" fill="#1f2430" />
        <path d="M142 78q8 6 16 0" stroke="#b4632a" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M116 126a36 30 0 0 1 68 0z" fill="#0f766e" />
        <path d="M118 44l32-14 32 14-32 14z" fill="#1f2430" />
        <path d="M182 44v20" stroke="#f59e0b" strokeWidth="5" strokeLinecap="round" />
        <circle className="scene-blink" cx="182" cy="70" r="6" fill="#f59e0b" />
      </g>
      <OpenBook x={262} y={128} cover="#2563eb" scale={0.72} />
      <g className="scene-float" style={{ animationDelay: '-2s' }}>
        <rect x="30" y="118" width="58" height="42" rx="11" fill="#f59e0b" />
        <path className="scene-blink" d="M59 128l3.4 7 7.6 1-5.5 5.3 1.3 7.6-6.8-3.9-6.8 3.9 1.3-7.6L48 136l7.6-1z" fill="#ffffff" />
      </g>
      <Sparkles points={[[52, 44, '#fde68a', 0], [292, 44, '#ffffff', 0.9]]} />
    </>
  ),
  // v9 "More Tools" scenes.
  'photo-doubt': (
    <>
      <Student x={66} y={162} shirt="#0891b2" />
      <g className="scene-float">
        <rect x="128" y="52" width="118" height="84" rx="18" fill="#0e7490" />
        <rect x="128" y="52" width="118" height="26" rx="13" fill="#ffffff" opacity="0.22" />
        <rect x="168" y="38" width="38" height="18" rx="7" fill="#155e75" />
        <circle cx="187" cy="96" r="27" fill="#ffffff" />
        <circle cx="187" cy="96" r="19" fill="#164e63" />
        <circle className="scene-glow" cx="180" cy="88" r="6" fill="#22d3ee" />
        <circle className="scene-blink" cx="232" cy="64" r="5" fill="#fde68a" />
      </g>
      <DocSheet x={288} y={76} c="#0891b2" r={10} d={-1.6} s={0.9} />
      <g fontFamily="Sora, sans-serif" fontWeight="800">
        <text className="scene-float" x="262" y="150" fontSize="30" fill="#ffffff">?</text>
      </g>
      <Sparkles points={[[110, 34, '#a5f3fc', 0], [310, 140, '#fde68a', 0.8]]} />
    </>
  ),
  'spin-learn': (
    <>
      <g className="scene-spin-slow">
        <circle cx="170" cy="92" r="62" fill="#db2777" />
        <path d="M170 92L170 30a62 62 0 0 1 54 31z" fill="#f59e0b" />
        <path d="M170 92l54 31a62 62 0 0 1-54 31z" fill="#7c3aed" />
        <path d="M170 92l-54 31a62 62 0 0 1 0-62z" fill="#0891b2" />
        <circle cx="170" cy="92" r="62" fill="none" stroke="#ffffff" strokeWidth="5" />
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <circle
            key={deg}
            cx={170 + 50 * Math.cos((deg * Math.PI) / 180)}
            cy={92 + 50 * Math.sin((deg * Math.PI) / 180)}
            r="5"
            fill="#ffffff"
            opacity="0.9"
          />
        ))}
      </g>
      <path d="M158 14h24l-12 20z" fill="#fde68a" className="scene-bob" />
      <circle cx="170" cy="92" r="17" fill="#ffffff" />
      <path className="scene-blink" d="M170 82l3 6.4 7 .8-5.2 4.8 1.4 7-6.2-3.5-6.2 3.5 1.4-7-5.2-4.8 7-.8z" fill="#db2777" />
      <Student x={56} y={164} shirt="#db2777" />
      <Trophy x={288} y={140} s={0.85} />
      <Sparkles points={[[92, 36, '#fbcfe8', 0], [262, 44, '#fde68a', 0.9]]} />
    </>
  ),
  'focus-timer': (
    <>
      <circle cx="176" cy="94" r="66" fill="#ffffff" opacity="0.95" />
      <circle cx="176" cy="94" r="66" fill="none" stroke="#0f766e" strokeWidth="8" strokeDasharray="12 9" className="scene-spin-slow" />
      {[0, 90, 180, 270].map((deg) => (
        <circle
          key={deg}
          cx={176 + 52 * Math.cos((deg * Math.PI) / 180)}
          cy={94 + 52 * Math.sin((deg * Math.PI) / 180)}
          r="4.5"
          fill="#14b8a6"
        />
      ))}
      <path d="M176 94V58M176 94l26 14" stroke="#134e4a" strokeWidth="7" strokeLinecap="round" fill="none" />
      <circle className="scene-glow" cx="176" cy="94" r="8" fill="#f59e0b" />
      <rect x="158" y="8" width="36" height="14" rx="7" fill="#0f766e" className="scene-bob" />
      <Student x={62} y={164} shirt="#0f766e" />
      <OpenBook x={288} y={126} cover="#14b8a6" scale={0.72} />
      <Sparkles points={[[96, 36, '#99f6e4', 0], [286, 44, '#fde68a', 0.8]]} />
    </>
  ),
  'exam-countdown': (
    <>
      <g className="scene-float">
        <rect x="104" y="34" width="132" height="122" rx="16" fill="#ffffff" />
        <path d="M104 50a16 16 0 0 1 16-16h100a16 16 0 0 1 16 16v22H104z" fill="#dc2626" />
        <rect x="128" y="22" width="10" height="24" rx="5" fill="#991b1b" />
        <rect x="202" y="22" width="10" height="24" rx="5" fill="#991b1b" />
        <text x="170" y="128" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="900" fontSize="52" fill="#dc2626">7</text>
        <text x="170" y="148" textAnchor="middle" fontFamily="Sora, sans-serif" fontWeight="800" fontSize="12" fill="#ea580c">DAYS LEFT</text>
      </g>
      <Student x={58} y={164} shirt="#dc2626" />
      <g className="scene-bob">
        <circle cx="284" cy="76" r="30" fill="#ffffff" opacity="0.95" />
        <circle cx="284" cy="76" r="30" fill="none" stroke="#ea580c" strokeWidth="6" />
        <path d="M284 76V58M284 76l13 8" stroke="#7c2d12" strokeWidth="5" strokeLinecap="round" fill="none" />
      </g>
      <Sparkles points={[[88, 40, '#fecaca', 0], [300, 146, '#fde68a', 0.8]]} />
    </>
  ),
  'progress-card': (
    <>
      <g transform="rotate(-5 170 96)" className="scene-float">
        <rect x="78" y="42" width="184" height="108" rx="18" fill="#2563eb" />
        <rect x="78" y="42" width="184" height="108" rx="18" fill="none" stroke="#ffffff" strokeWidth="3" opacity="0.55" />
        <circle cx="120" cy="84" r="21" fill="#f2c49b" />
        <path d="M99 82a21 21 0 0 1 42 0l-4-11a24 16 0 0 0-34 0z" fill="#1f2430" />
        <path d="M104 128a16 13 0 0 1 32 0z" fill="#db2777" />
        <rect x="154" y="66" width="84" height="11" rx="5.5" fill="#ffffff" opacity="0.92" />
        <rect x="154" y="86" width="58" height="9" rx="4.5" fill="#bfdbfe" />
        <rect x="154" y="112" width="84" height="10" rx="5" fill="#1e3a8a" opacity="0.55" />
        <rect x="154" y="112" width="58" height="10" rx="5" fill="#f59e0b" />
      </g>
      <g className="scene-bob">
        <circle cx="272" cy="52" r="24" fill="#f59e0b" />
        <path className="scene-blink" d="M272 38l4.2 8.6 9.5 1.2-7 6.5 1.9 9.4-8.6-4.7-8.6 4.7 1.9-9.4-7-6.5 9.5-1.2z" fill="#fff7ed" />
      </g>
      <Student x={52} y={166} shirt="#2563eb" />
      <Sparkles points={[[66, 44, '#bfdbfe', 0], [304, 140, '#f9a8d4', 0.9]]} />
    </>
  ),
  timetable: (
    <>
      <g className="scene-float">
        <rect x="92" y="30" width="156" height="128" rx="16" fill="#ffffff" />
        <path d="M92 46a16 16 0 0 1 16-16h124a16 16 0 0 1 16 16v18H92z" fill="#4f46e5" />
        <rect x="116" y="18" width="10" height="24" rx="5" fill="#312e81" />
        <rect x="214" y="18" width="10" height="24" rx="5" fill="#312e81" />
        {['#4f46e5', '#0891b2', '#0d9488', '#db2777', '#f59e0b', '#7c3aed', '#2563eb', '#059669', '#ea580c'].map((c, i) => (
          <rect
            key={c}
            x={106 + (i % 3) * 46}
            y={76 + Math.floor(i / 3) * 26}
            width="38"
            height="18"
            rx="6"
            fill={c}
            opacity={i === 4 ? 1 : 0.75}
            className={i === 4 ? 'scene-blink' : undefined}
          />
        ))}
      </g>
      <Student x={54} y={164} shirt="#4f46e5" />
      <g className="scene-bob">
        <circle cx="288" cy="128" r="24" fill="#0d9488" />
        <path d="M276 128l9 9 16-18" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </g>
      <Sparkles points={[[74, 40, '#c7d2fe', 0], [296, 48, '#99f6e4', 0.8]]} />
    </>
  ),
};

export const SectionScene: React.FC<{ view: SceneView; className?: string }> = ({ view, className = '' }) => (
  <svg
    viewBox="0 0 340 190"
    aria-hidden="true"
    focusable="false"
    data-section-scene={view}
    className={`section-scene ${className}`}
    preserveAspectRatio="xMidYMid meet"
  >
    {SCENES[view]}
  </svg>
);

export default SectionScene;

/** Standalone Black Panther robot mascot (chat avatar / empty state). */
export const PantherRobotMascot: React.FC<{ className?: string }> = ({ className = 'h-16 w-16' }) => (
  <svg viewBox="-72 -82 144 142" aria-hidden="true" focusable="false" className={`section-scene-mascot ${className}`}>
    <PantherRobot x={-4} y={6} scale={1.05} />
  </svg>
);
