import React, { useEffect, useRef } from 'react';
import heroDeskImg from '../assets/images/hero_study_workspace_1798216541823.jpg';

/**
 * LandingHeroBook — v11 landing hero centerpiece: the open book IS
 * the box. The stage takes the book's own aspect ratio and the book,
 * both base pages and every turning leaf fill it edge-to-edge
 * (100% × 100%, leaves exactly one full page wide/tall, turning
 * 0° → 180° so a leaf always lands flat covering the whole page —
 * no half pages, no empty margins). Symbol coins orbit the box
 * perimeter (JS rAF so depth/z-order stays correct; static under
 * prefers-reduced-motion), with a floating graduation cap, glowing
 * lightbulb, small globe and sparkles overlaid in the corners, and
 * the working EN / தமிழ் pill toggle overlaid at the bottom centre
 * (page content keeps clear of it). All styling lives in the
 * landing-scoped blocks at the end of src/index.css
 * (landing- / hero-book- prefixes; geometry in the v11 block).
 */

export type LandingLang = 'en' | 'ta';

const COINS: Array<{ glyph: string; violet?: boolean; phase: number }> = [
  { glyph: 'π', phase: 0 },
  { glyph: '∞', violet: true, phase: (Math.PI * 2 * 1) / 7 },
  { glyph: 'Σ', phase: (Math.PI * 2 * 2) / 7 },
  { glyph: 'Δ', violet: true, phase: (Math.PI * 2 * 3) / 7 },
  { glyph: 'A+', phase: (Math.PI * 2 * 4) / 7 },
  { glyph: '▶', violet: true, phase: (Math.PI * 2 * 5) / 7 },
  { glyph: '?', phase: (Math.PI * 2 * 6) / 7 },
];

const SPARKLES: Array<{ left: string; top: string; size: number; delay: number }> = [
  { left: '3%', top: '8%', size: 18, delay: 0 },
  { left: '22%', top: '2.5%', size: 14, delay: -0.9 },
  { left: '50%', top: '1.5%', size: 17, delay: -1.7 },
  { left: '78%', top: '2.5%', size: 14, delay: -0.4 },
  { left: '95%', top: '10%', size: 18, delay: -2.2 },
  { left: '1.5%', top: '42%', size: 15, delay: -1.3 },
  { left: '96%', top: '46%', size: 16, delay: -0.7 },
  { left: '3%', top: '76%', size: 15, delay: -2.6 },
  { left: '94%', top: '80%', size: 14, delay: -1.1 },
  { left: '30%', top: '94%', size: 13, delay: -2.9 },
  { left: '68%', top: '95%', size: 15, delay: -0.2 },
];


/** One turning leaf: front = right-hand page, back = left-hand page. */
interface BookLeafFace {
  kickerEn: string;
  kickerTa: string;
  titleEn: string;
  titleTa: string;
  noteEn: string;
  noteTa: string;
  pills?: string[];
}
interface BookLeaf { front: BookLeafFace; back: BookLeafFace }

/* Four leaves turn one-by-one (next, next, next, next) and then back
   in reverse order — see hero-book-leaf-1..4 keyframes in index.css.
   Base pages underneath are always a complete readable spread. */
const BOOK_LEAVES: BookLeaf[] = [
  {
    front: { kickerEn: 'Chapter 2', kickerTa: 'அத்தியாயம் 2', titleEn: 'Light Reactions', titleTa: 'ஒளி வினைகள்', noteEn: '⚡ ATP + NADPH', noteTa: '⚡ ATP + NADPH' },
    back: { kickerEn: 'Chapter 1 · Summary', kickerTa: 'அத்தியாயம் 1 · சுருக்கம்', titleEn: 'Key Points', titleTa: 'முக்கிய குறிப்புகள்', noteEn: '✓ Sunlight + Water', noteTa: '✓ சூரிய ஒளி + நீர்' },
  },
  {
    front: { kickerEn: 'Chapter 3', kickerTa: 'அத்தியாயம் 3', titleEn: 'Calvin Cycle', titleTa: 'கால்வின் சுழற்சி', noteEn: 'CO₂ → Glucose', noteTa: 'CO₂ → குளுக்கோஸ்' },
    back: { kickerEn: 'Mark-wise Answers', kickerTa: 'மதிப்பெண் விடைகள்', titleEn: 'Chapter 2', titleTa: 'அத்தியாயம் 2', noteEn: '✨ Black Panther AI', noteTa: '✨ Black Panther AI', pills: ['1', '2', '5', '16'] },
  },
  {
    front: { kickerEn: 'Quiz Time', kickerTa: 'வினாடி வினா', titleEn: 'Quick Check', titleTa: 'விரைவு சோதனை', noteEn: '5 Questions ✨', noteTa: '5 கேள்விகள் ✨', pills: ['A', 'B', 'C', 'D'] },
    back: { kickerEn: 'Chapter 3 · Summary', kickerTa: 'அத்தியாயம் 3 · சுருக்கம்', titleEn: 'Remember', titleTa: 'நினைவில் கொள்', noteEn: '✓ Chloroplast', noteTa: '✓ பசுங்கணிகம்' },
  },
  {
    front: { kickerEn: 'Flashcards', kickerTa: 'ஃபிளாஷ் கார்டுகள்', titleEn: 'Flip & Recall', titleTa: 'திருப்பி நினைவுகூர்', noteEn: '✨ Black Panther AI', noteTa: '✨ Black Panther AI' },
    back: { kickerEn: 'Well Done', kickerTa: 'நன்றாகச் செய்தாய்', titleEn: 'Chapter Complete', titleTa: 'அத்தியாயம் முடிந்தது', noteEn: '⭐ Keep Going!', noteTa: '⭐ தொடர்ந்து படி!' },
  },
];

const LeafFaceContent: React.FC<{ face: BookLeafFace; ta: boolean }> = ({ face, ta }) => (
  <>
    <span className="hero-book-page-kicker">{ta ? face.kickerTa : face.kickerEn}</span>
    <span className="hero-book-page-title">{ta ? face.titleTa : face.titleEn}</span>
    {face.pills ? (
      <span className="hero-book-marks">
        {face.pills.map((pill) => (
          <i key={pill}>{pill}</i>
        ))}
      </span>
    ) : null}
    <span className="hero-book-lines" />
    <span className="hero-book-page-note">{ta ? face.noteTa : face.noteEn}</span>
  </>
);

const GradCap: React.FC = () => (
  <svg viewBox="0 0 96 72" className="landing-hero-svg" aria-hidden="true">
    <defs>
      <linearGradient id="landing-cap-top" x1="0" y1="0" x2="96" y2="72" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#334155" />
        <stop offset="0.55" stopColor="#0f172a" />
        <stop offset="1" stopColor="#4c1d95" />
      </linearGradient>
    </defs>
    <ellipse cx="48" cy="66" rx="30" ry="5" fill="#451a03" opacity="0.28" />
    <path d="M26 40v14c0 7 10 12 22 12s22-5 22-12V40L48 50Z" fill="#1e293b" />
    <path d="M26 40v14c0 7 10 12 22 12V50Z" fill="#0f172a" opacity="0.55" />
    <polygon points="48,8 94,30 48,52 2,30" fill="url(#landing-cap-top)" stroke="#f59e0b" strokeWidth="2" strokeLinejoin="round" />
    <polygon points="48,14 80,30 48,46 16,30" fill="#ffffff" opacity="0.10" />
    <circle cx="48" cy="30" r="4.5" fill="#fbbf24" />
    <path d="M48 30c14 2 24 6 30 12v14" fill="none" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
    <circle cx="78" cy="60" r="5" fill="#fbbf24" stroke="#d97706" strokeWidth="1.5" />
  </svg>
);

const GlowBulb: React.FC = () => (
  <svg viewBox="0 0 72 96" className="landing-hero-svg" aria-hidden="true">
    <defs>
      <radialGradient id="landing-bulb-glass" cx="0.38" cy="0.3" r="0.85">
        <stop offset="0" stopColor="#fffbeb" />
        <stop offset="0.45" stopColor="#fde68a" />
        <stop offset="1" stopColor="#f59e0b" />
      </radialGradient>
    </defs>
    <g stroke="#fbbf24" strokeWidth="3.5" strokeLinecap="round" opacity="0.9">
      <path d="M36 2v8M10 12l6 6M62 12l-6 6M4 38h8M60 38h8" />
    </g>
    <path
      d="M36 14a24 24 0 0 1 13 43.6c-2.4 1.7-3.5 3.4-3.8 6.4H26.8c-.3-3-1.4-4.7-3.8-6.4A24 24 0 0 1 36 14Z"
      fill="url(#landing-bulb-glass)"
      stroke="#d97706"
      strokeWidth="2"
    />
    <path d="M29 52c2-9 5-13 7-13s5 4 7 13" fill="none" stroke="#b45309" strokeWidth="3" strokeLinecap="round" />
    <path d="M31 46V64M41 46v18" stroke="#92400e" strokeWidth="2.4" strokeLinecap="round" />
    <rect x="27" y="66" width="18" height="5" rx="2.5" fill="#64748b" />
    <rect x="27" y="73" width="18" height="5" rx="2.5" fill="#475569" />
    <path d="M30 82h12l-2.4 6h-7.2Z" fill="#334155" />
    <ellipse cx="27" cy="30" rx="6" ry="10" fill="#ffffff" opacity="0.65" transform="rotate(-18 27 30)" />
  </svg>
);

const Globe: React.FC = () => (
  <svg viewBox="0 0 84 96" className="landing-hero-svg" aria-hidden="true">
    <defs>
      <radialGradient id="landing-globe-sea" cx="0.34" cy="0.28" r="0.9">
        <stop offset="0" stopColor="#bae6fd" />
        <stop offset="0.55" stopColor="#38bdf8" />
        <stop offset="1" stopColor="#0369a1" />
      </radialGradient>
      <clipPath id="landing-globe-clip">
        <circle cx="42" cy="38" r="30" />
      </clipPath>
    </defs>
    <ellipse cx="42" cy="91" rx="24" ry="4" fill="#451a03" opacity="0.3" />
    <path d="M14 58a34 34 0 0 0 56 0" fill="none" stroke="#b45309" strokeWidth="4" strokeLinecap="round" />
    <path d="M42 74v10M28 88h28" stroke="#92400e" strokeWidth="4.5" strokeLinecap="round" />
    <circle cx="42" cy="38" r="30" fill="url(#landing-globe-sea)" stroke="#075985" strokeWidth="2" />
    <g clipPath="url(#landing-globe-clip)">
      <path d="M18 26c7-7 18-6 20 0 1.4 4.4-4 6-8 9-5 3.6-12 2-14-3-1.2-3 0-4.6 2-6Z" fill="#22c55e" />
      <path d="M34 46c6-2 11 2 10 8-.8 5-6 11-10 10-4.6-1.2-5-15 0-18Z" fill="#16a34a" />
      <path d="M52 20c8-3 17 2 16 8-.8 5-8 6-13 4-6-2.4-8-9-3-12Z" fill="#4ade80" />
      <path d="M56 44c6-1 11 3 9.6 8-1.2 4.4-8 6-11.4 3-3.6-3.2-2.4-10 1.8-11Z" fill="#22c55e" />
      <g fill="none" stroke="#e0f2fe" strokeWidth="1.6" opacity="0.85">
        <ellipse cx="42" cy="38" rx="14" ry="30" />
        <ellipse cx="42" cy="38" rx="25" ry="30" />
        <path d="M12 38h60M16 22h52M16 54h52" />
      </g>
      <ellipse cx="30" cy="22" rx="10" ry="6" fill="#ffffff" opacity="0.5" transform="rotate(-24 30 22)" />
    </g>
  </svg>
);

export const LandingHeroBook: React.FC<{
  lang: LandingLang;
  onLangChange: (lang: LandingLang) => void;
}> = ({ lang, onLangChange }) => {
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const coinRefs = useRef<Array<HTMLSpanElement | null>>([]);

  /* Orbiting coins: elliptical path around the book, smaller/fainter
     behind it (z below the book), larger in front. Pauses when the
     hero is off-screen or the tab is hidden; one static placement
     under prefers-reduced-motion. */
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const place = (t: number) => {
      const w = scene.clientWidth;
      const h = scene.clientHeight;
      // v11: the book fills the whole box, so coins orbit the box
      // perimeter itself — centred on the box, hugging its edges,
      // with the whole coin (incl. its scale-up in front) kept
      // inside the rounded frame. Coins are anchored at left/top
      // 50% in CSS; centreY is therefore 0 (box centre).
      const coinHalf = w <= 430 ? 19 : 22;
      const rx = Math.max(60, w / 2 - coinHalf * 1.12 - 5);
      /* v17: orbit centred on the stage (was -4% of height, which
         pushed top coins past the frame and clipped them). With
         centreY = 0 the whole coin incl. front scale-up stays
         inside the stage on laptop and mobile. */
      const centreY = 0;
      const ry = Math.max(52, h / 2 - coinHalf * 1.12 - 5);
      COINS.forEach((coin, i) => {
        const el = coinRefs.current[i];
        if (!el) return;
        const a = coin.phase + t;
        const depth = Math.sin(a); // 1 = front/bottom, -1 = back/top
        const x = Math.cos(a) * rx;
        const y = centreY + depth * ry;
        const scale = 0.78 + (depth + 1) * 0.17;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${(Math.cos(a) * 10).toFixed(1)}deg)`;
        // v11: book fills the box, so even "behind" coins stay visible
        // above the pages (27) — depth reads via scale/opacity; front
        // coins (34) pass over cap/bulb/globe, under the pill (40).
        el.style.zIndex = depth > 0.05 ? '34' : '27';
        el.style.opacity = `${0.82 + (depth + 1) * 0.09}`;
      });
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      place(0.6);
      return;
    }
    let raf = 0;
    let angle = 0.6;
    let last = performance.now();
    let visible = true;
    const tick = (now: number) => {
      const dt = Math.min(now - last, 64);
      last = now;
      if (visible && !document.hidden) {
        angle += (dt / 1000) * 0.42; // ~15s per orbit
        place(angle);
      }
      raf = requestAnimationFrame(tick);
    };
    place(angle);
    raf = requestAnimationFrame(tick);
    const io =
      'IntersectionObserver' in window
        ? new IntersectionObserver((entries) => {
            visible = entries[0]?.isIntersecting ?? true;
          })
        : null;
    io?.observe(scene);
    const onResize = () => place(angle);
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const ta = lang === 'ta';

  return (
    <div ref={sceneRef} className="hero-book-scene">
      <img
        src={heroDeskImg}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        className="hero-book-bg"
      />
      <div aria-hidden="true" className="hero-book-warmth" />
      <div aria-hidden="true" className="hero-book-halo" />
      <div aria-hidden="true" className="hero-book-arch" />
      <div aria-hidden="true" className="hero-book-orbit-ring" />
      <div aria-hidden="true" className="hero-book-orbit-ring hero-book-orbit-ring-2" />
      <div aria-hidden="true" className="hero-book-desk-glow" />

      {SPARKLES.map((s, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="landing-hero-sparkle"
          style={{ left: s.left, top: s.top, fontSize: s.size, animationDelay: `${s.delay}s` }}
        >
          ✨
        </span>
      ))}

      <div aria-hidden="true" className="landing-hero-float landing-hero-cap">
        <GradCap />
      </div>
      <div aria-hidden="true" className="landing-hero-float landing-hero-bulb">
        <GlowBulb />
      </div>
      <div aria-hidden="true" className="landing-hero-float landing-hero-globe">
        <Globe />
      </div>

      {/* 3D open book */}
      <div aria-hidden="true" className="hero-book">
        <div className="hero-book-float">
          <div className="hero-book-3d">
            <div className="hero-book-cover" />
            <div className="hero-book-page hero-book-page-left">
              <span className="hero-book-page-kicker">{ta ? 'அத்தியாயம் 1' : 'Chapter 1'}</span>
              <span className="hero-book-page-title">{ta ? 'ஒளிச்சேர்க்கை' : 'Photosynthesis'}</span>
              <span className="hero-book-lines" />
              <span className="hero-book-page-note">{ta ? '6CO₂ + 6H₂O → C₆H₁₂O₆' : '6CO₂ + 6H₂O → C₆H₁₂O₆'}</span>
            </div>
            <div className="hero-book-page hero-book-page-right">
              <span className="hero-book-page-kicker">{ta ? 'மதிப்பெண் விடைகள்' : 'Mark-wise Q&A'}</span>
              <span className="hero-book-marks">
                <i>1</i>
                <i>2</i>
                <i>5</i>
                <i>16</i>
              </span>
              <span className="hero-book-lines hero-book-lines-right" />
              <span className="hero-book-page-note">{ta ? '✨ Black Panther AI' : '✨ Black Panther AI'}</span>
            </div>
            {BOOK_LEAVES.map((leaf, i) => (
              <div key={i} className={`hero-book-leaf hero-book-leaf-${i + 1}`}>
                <div className="hero-book-leaf-face hero-book-leaf-front">
                  <LeafFaceContent face={leaf.front} ta={ta} />
                </div>
                <div className="hero-book-leaf-face hero-book-leaf-back">
                  <LeafFaceContent face={leaf.back} ta={ta} />
                </div>
              </div>
            ))}
            <div className="hero-book-spine" />
            <div className="hero-book-ribbon" />
          </div>
          <div className="hero-book-shadow" />
        </div>
      </div>

      {/* Orbiting symbol coins */}
      {COINS.map((coin, i) => (
        <span
          key={coin.glyph}
          ref={(el) => {
            coinRefs.current[i] = el;
          }}
          aria-hidden="true"
          className={`landing-coin${coin.violet ? ' landing-coin-violet' : ''}`}
        >
          {coin.glyph}
        </span>
      ))}

      {/* Working language pill (reference dots + EN / தமிழ் switch) */}
      <div className="landing-lang-pill" role="group" aria-label="Hero language / மொழி">
        <span aria-hidden="true" className="landing-lang-dots">
          <i className="landing-dot-green" />
          <i className="landing-dot-yellow" />
          <i className="landing-dot-red" />
        </span>
        <button
          type="button"
          aria-pressed={!ta}
          onClick={() => onLangChange('en')}
          className={`landing-lang-btn lp-focus${!ta ? ' is-active' : ''}`}
        >
          EN
        </button>
        <button
          type="button"
          aria-pressed={ta}
          onClick={() => onLangChange('ta')}
          className={`landing-lang-btn lp-focus${ta ? ' is-active' : ''}`}
        >
          தமிழ்
        </button>
      </div>
    </div>
  );
};

export default LandingHeroBook;
