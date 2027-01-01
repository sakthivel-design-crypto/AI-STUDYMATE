import React, { useId } from 'react';

/**
 * Logo — AI StudyMate brand mark (v3).
 *
 * A layered open book with stacked pages peeking out behind it and an
 * upward spark rising from the spine, on a blue -> violet -> teal
 * gradient tile. Bold, rounded shapes so it stays readable down to
 * 24px (favicon / bottom nav). The same artwork lives in
 * `public/icon.svg` for the PWA / favicon PNGs — keep the two in sync.
 */

export interface LogoProps {
  /** Rendered width/height in px. Defaults to 40. */
  size?: number;
  className?: string;
  /** Accessible name. Omit for a purely decorative mark. */
  title?: string;
  /** Slow 3D rotateY flip loop (hero/CTA). Paused under reduced motion. */
  flip?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ size = 40, className, title, flip }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bg = `sm-bg-${uid}`;
  const pageL = `sm-page-l-${uid}`;
  const pageR = `sm-page-r-${uid}`;
  const spark = `sm-spark-${uid}`;

  const mark = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2563EB" />
          <stop offset="0.55" stopColor="#7C3AED" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
        <linearGradient id={pageL} x1="104" y1="196" x2="256" y2="404" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={pageR} x1="408" y1="196" x2="256" y2="404" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EDE9FE" />
        </linearGradient>
        <linearGradient id={spark} x1="216" y1="84" x2="296" y2="184" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FDE68A" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      {/* Gradient tile + gloss */}
      <rect width="512" height="512" rx="116" fill={`url(#${bg})`} />
      <ellipse cx="160" cy="70" rx="220" ry="96" fill="#FFFFFF" opacity="0.18" transform="rotate(-18 160 70)" />
      <circle cx="430" cy="428" r="120" fill="#FFFFFF" opacity="0.08" />
      <rect x="15" y="15" width="482" height="482" rx="104" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="3" />

      {/* Stacked pages peeking out behind the book */}
      <rect x="122" y="176" width="268" height="196" rx="30" fill="#FFFFFF" opacity="0.26" transform="rotate(-8 256 274)" />
      <rect x="122" y="176" width="268" height="196" rx="30" fill="#FFFFFF" opacity="0.38" transform="rotate(8 256 274)" />

      {/* Open book */}
      <ellipse cx="256" cy="420" rx="156" ry="20" fill="#0F172A" opacity="0.28" />
      <path d="M256 232C212 202 158 194 104 208V384C158 370 212 378 256 408Z" fill={`url(#${pageL})`} stroke="#0F172A" strokeOpacity="0.55" strokeWidth="5" strokeLinejoin="round" />
      <path d="M256 232C300 202 354 194 408 208V384C354 370 300 378 256 408Z" fill={`url(#${pageR})`} stroke="#0F172A" strokeOpacity="0.55" strokeWidth="5" strokeLinejoin="round" />
      <path d="M348 206V282L366 266L384 282V212C372 208 360 206 348 206Z" fill="#0D9488" opacity="0.9" />
      <path d="M134 252C168 244 204 250 232 264" stroke="#2563EB" strokeOpacity="0.75" strokeWidth="13" strokeLinecap="round" />
      <path d="M134 288C168 280 204 286 232 300" stroke="#7C3AED" strokeOpacity="0.6" strokeWidth="13" strokeLinecap="round" />
      <path d="M134 324C168 316 204 322 232 336" stroke="#0D9488" strokeOpacity="0.55" strokeWidth="13" strokeLinecap="round" />
      <path d="M282 300C306 288 330 282 352 284" stroke="#7C3AED" strokeOpacity="0.6" strokeWidth="13" strokeLinecap="round" />
      <path d="M282 336C312 322 344 316 378 324" stroke="#2563EB" strokeOpacity="0.55" strokeWidth="13" strokeLinecap="round" />
      <path d="M256 232V408" stroke="#7C3AED" strokeOpacity="0.55" strokeWidth="9" strokeLinecap="round" />

      {/* Rising dots from the spine up to the spark */}
      <circle cx="256" cy="206" r="9" fill="#FFFFFF" opacity="0.95" />
      <circle cx="256" cy="182" r="6.5" fill="#FDE68A" opacity="0.95" />

      {/* Upward spark */}
      <path d="M256 72L272 118L318 134L272 150L256 196L240 150L194 134L240 118Z" fill={`url(#${spark})`} stroke="#FFFFFF" strokeWidth="6" strokeLinejoin="round" />
      <path d="M118 104L125 126L147 133L125 140L118 162L111 140L89 133L111 126Z" fill="#FFFFFF" opacity="0.95" />
      <path d="M402 118L408 136L426 142L408 148L402 166L396 148L378 142L396 136Z" fill="#99F6E4" opacity="0.95" />
    </svg>
  );

  if (!flip) return mark;
  return (
    <span className="logo-3d-stage" style={{ width: size, height: size }} aria-hidden={title ? undefined : true}>
      <span className="logo-3d-flip">{mark}</span>
      <span aria-hidden="true" className="logo-3d-shadow" />
    </span>
  );
};

export default Logo;
