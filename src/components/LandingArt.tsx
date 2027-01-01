import React from 'react';

/* Open-book illustration (SVG, decorative). */
export const OpenBook: React.FC = () => (
  <svg viewBox="0 0 180 128" className="lp-book h-auto w-[7.25rem] sm:w-[10rem]" aria-hidden="true">
    <defs>
      <linearGradient id="lp-book-cover" x1="0" y1="0" x2="180" y2="128" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#2563eb" /><stop offset="0.55" stopColor="#7c3aed" /><stop offset="1" stopColor="#ec4899" />
      </linearGradient>
      <linearGradient id="lp-book-page" x1="0" y1="0" x2="0" y2="128" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#fffaf0" /><stop offset="0.6" stopColor="#fdf0d2" /><stop offset="1" stopColor="#f6ddab" />
      </linearGradient>
    </defs>
    <ellipse cx="90" cy="116" rx="66" ry="8" fill="#4c1d95" opacity="0.22" />
    <path d="M90 30C66 14 34 10 12 18v88c22-8 54-4 78 12 24-16 56-20 78-12V18c-22-8-54-4-78 12Z" fill="url(#lp-book-cover)" />
    <path d="M90 38C68 24 40 20 20 27v72c20-7 48-3 70 11Z" fill="url(#lp-book-page)" />
    <path d="M90 38c22-14 50-18 70-11v72c-20-7-48-3-70 11Z" fill="url(#lp-book-page)" />
    <path d="M90 38v72" stroke="#c4b5fd" strokeWidth="3" strokeLinecap="round" />
    <path d="M32 44c14-4 30-3 46 5M32 60c14-4 30-3 46 5M32 76c12-3 26-3 40 3" stroke="#93c5fd" strokeWidth="5" strokeLinecap="round" fill="none" />
    <path d="M102 49c16-8 32-9 46-5M102 65c16-8 32-9 46-5M108 79c14-6 28-6 40-3" stroke="#f9a8d4" strokeWidth="5" strokeLinecap="round" fill="none" />
    <path d="M90 6l3.2 8.4L102 17l-8.8 2.6L90 28l-3.2-8.4L78 17l8.8-2.6Z" fill="#f59e0b" />
    <circle cx="28" cy="12" r="4" fill="#2dd4bf" /><circle cx="154" cy="10" r="5" fill="#f59e0b" />
    <circle cx="166" cy="34" r="3.5" fill="#38bdf8" /><circle cx="12" cy="42" r="3.5" fill="#ec4899" />
  </svg>
);

/* Mind-map illustration (SVG, decorative). */
export const MindMapArt: React.FC<{ className?: string }> = ({ className = 'h-auto w-full' }) => (
  <svg viewBox="0 0 320 200" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="lp-mm-gloss" x1="0" y1="0" x2="320" y2="200" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#fff" stopOpacity="0.35" /><stop offset="0.5" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path d="M160 100C120 78 92 58 66 40M160 100c40-22 68-42 94-60M160 100c-38 24-66 42-92 58M160 100c38 24 66 42 92 58" stroke="#c4b5fd" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    <rect x="104" y="76" width="112" height="48" rx="16" fill="#7c3aed" />
    <rect x="104" y="76" width="112" height="48" rx="16" fill="url(#lp-mm-gloss)" />
    <text x="160" y="105" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="800" fontFamily="Sora, sans-serif">Core Concept</text>
    {[
      { x: 14, y: 16, label: 'Definition', fill: '#2563eb' },
      { x: 222, y: 16, label: 'Mechanism', fill: '#db2777' },
      { x: 14, y: 140, label: 'Example', fill: '#0d9488' },
      { x: 222, y: 140, label: 'Formula', fill: '#d97706' },
    ].map((n) => (
      <g key={n.label}>
        <rect x={n.x} y={n.y} width="84" height="38" rx="13" fill={n.fill} />
        <rect x={n.x} y={n.y} width="84" height="19" rx="9" fill="#fff" opacity="0.22" />
        <text x={n.x + 42} y={n.y + 24} textAnchor="middle" fill="#fff" fontSize="12.5" fontWeight="700" fontFamily="Sora, sans-serif">{n.label}</text>
      </g>
    ))}
  </svg>
);

