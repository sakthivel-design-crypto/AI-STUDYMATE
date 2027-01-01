import React, { useId } from 'react';
import type { AvatarOption } from '../utils/avatars';

/**
 * AvatarArt — rich layered SVG avatar with a 3D-render look (gradient scene,
 * glossy orbs, shaded hair/outfit, specular highlights) and gentle motion:
 * float, orbiting ring, twinkling sparkles, blinking eyes, shine sweep.
 * Pure SVG/CSS, so every avatar is 0 KB of image assets. Motion stops under
 * prefers-reduced-motion (see index.css .avatar-art-* rules).
 */

function HairBack({ option }: { option: AvatarOption }) {
  const { hair, hairStyle } = option;
  if (hairStyle === 'long' || hairStyle === 'waves') {
    return (
      <path
        d="M34 44c0-16 12-27 26-27s26 11 26 27v34c0 6-4 9-9 9H43c-5 0-9-3-9-9V44z"
        fill={hair}
      />
    );
  }
  if (hairStyle === 'bob') {
    return (
      <path
        d="M33 46c0-17 12-29 27-29s27 12 27 29v22c0 5-4 8-9 8H42c-5 0-9-3-9-8V46z"
        fill={hair}
      />
    );
  }
  if (hairStyle === 'ponytail') {
    return (
      <g fill={hair}>
        <ellipse cx="90" cy="58" rx="10" ry="24" transform="rotate(-14 90 58)" />
        <ellipse cx="86" cy="40" rx="7" ry="9" transform="rotate(-14 86 40)" opacity="0.85" />
      </g>
    );
  }
  return null;
}

function HairTop({ option }: { option: AvatarOption }) {
  const { hair, hairStyle, accent } = option;
  switch (hairStyle) {
    case 'spiky':
      return (
        <path
          d="M36 46l3-14 7 8 4-15 8 10 6-14 6 13 8-9 3 14 6-6-1 13c-14-7-36-7-50 0z"
          fill={hair}
        />
      );
    case 'curly':
      return (
        <g fill={hair}>
          <circle cx="42" cy="38" r="11" />
          <circle cx="54" cy="30" r="12" />
          <circle cx="67" cy="30" r="12" />
          <circle cx="79" cy="38" r="11" />
          <circle cx="60" cy="36" r="12" />
          <ellipse cx="52" cy="28" rx="7" ry="4" fill="#ffffff" opacity="0.18" />
        </g>
      );
    case 'sidepart':
      return (
        <g>
          <path
            d="M35 48c-1-17 10-28 25-28 14 0 24 9 25 24-10-9-24-12-36-8-6 2-10 6-14 12z"
            fill={hair}
          />
          <path d="M44 34c8-7 20-9 30-5" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.22" />
        </g>
      );
    case 'bun':
      return (
        <g>
          <circle cx="60" cy="18" r="11" fill={hair} />
          <ellipse cx="56" cy="14" rx="5" ry="3" fill="#ffffff" opacity="0.25" />
          <path d="M35 48c0-16 11-27 25-27s25 11 25 27c-7-8-15-12-25-12s-18 4-25 12z" fill={hair} />
          <circle cx="60" cy="27" r="3.2" fill={accent} />
        </g>
      );
    case 'waves':
      return (
        <path
          d="M34 50c-2-18 10-31 26-31s28 13 26 31c-4-9-9-13-14-11-3 1-5-3-10-4-7-1-11 3-16 2-5-1-9 4-12 13z"
          fill={hair}
        />
      );
    case 'long':
    case 'bob':
    case 'ponytail':
      return (
        <g>
          <path d="M34 50c0-18 11-30 26-30s26 12 26 30c-6-10-14-15-26-15s-20 5-26 15z" fill={hair} />
          <path d="M45 30c6-5 15-7 23-5" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.2" />
        </g>
      );
    case 'short':
    default:
      return (
        <g>
          <path d="M35 48c0-17 11-28 25-28s25 11 25 28c-8-8-16-11-25-11s-17 3-25 11z" fill={hair} />
          <path d="M45 31c7-6 17-8 26-5" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.2" />
        </g>
      );
  }
}

function Accessory({ option }: { option: AvatarOption }) {
  const { accessory, accent } = option;
  switch (accessory) {
    case 'glasses':
      return (
        <g fill="none" stroke="#0f172a" strokeWidth="3">
          <circle cx="49" cy="56" r="9.5" fill="#ffffff" fillOpacity="0.14" />
          <circle cx="71" cy="56" r="9.5" fill="#ffffff" fillOpacity="0.14" />
          <path d="M58.5 55h3M39.5 53l-5-2M80.5 53l5-2" strokeLinecap="round" />
        </g>
      );
    case 'headphones':
      return (
        <g>
          <path d="M34 58c0-24 12-38 26-38s26 14 26 38" fill="none" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
          <rect x="27" y="52" width="13" height="22" rx="6" fill="#0f172a" />
          <rect x="80" y="52" width="13" height="22" rx="6" fill="#0f172a" />
          <rect x="30" y="56" width="7" height="14" rx="3.5" fill={accent} />
          <rect x="83" y="56" width="7" height="14" rx="3.5" fill={accent} />
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d="M34 42c2-14 13-22 26-22s24 8 26 22z" fill={accent} />
          <path d="M28 44c20-6 44-6 64 0 3 1 2 6-2 7H30c-4-1-5-6-2-7z" fill="#0f172a" opacity="0.82" />
          <ellipse cx="52" cy="28" rx="10" ry="4" fill="#ffffff" opacity="0.35" />
        </g>
      );
    case 'bow':
      return (
        <g>
          <path d="M76 28L60 20v16zM76 28l16-8v16z" fill={accent} />
          <circle cx="76" cy="28" r="5" fill="#ffffff" opacity="0.9" />
          <circle cx="76" cy="28" r="3" fill={accent} />
        </g>
      );
    case 'earrings':
      return (
        <g fill="#fbbf24">
          <circle cx="35" cy="64" r="3.4" />
          <circle cx="85" cy="64" r="3.4" />
          <circle cx="34" cy="63" r="1.2" fill="#fff7ed" />
          <circle cx="84" cy="63" r="1.2" fill="#fff7ed" />
        </g>
      );
    default:
      return null;
  }
}

export const AvatarArt: React.FC<{
  option: AvatarOption;
  className?: string;
  title?: string;
}> = ({ option, className = '', title }) => {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bgId = `avbg-${rawId}`;
  const skinId = `avskin-${rawId}`;
  const outfitId = `avout-${rawId}`;
  const clipId = `avclip-${rawId}`;

  return (
    <svg
      viewBox="0 0 120 120"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`avatar-art block ${className}`}
      focusable="false"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={option.bg[0]} />
          <stop offset="100%" stopColor={option.bg[1]} />
        </linearGradient>
        <radialGradient id={skinId} cx="0.38" cy="0.3" r="0.95">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="42%" stopColor={option.skin} />
          <stop offset="100%" stopColor={option.skinShade} />
        </radialGradient>
        <linearGradient id={outfitId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={option.outfit} />
          <stop offset="100%" stopColor={option.outfitShade} />
        </linearGradient>
        <clipPath id={clipId}>
          <rect x="0" y="0" width="120" height="120" rx="26" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="120" height="120" fill={`url(#${bgId})`} />
        {/* Glossy 3D scene orbs + orbiting ring */}
        <circle cx="18" cy="22" r="17" fill="#ffffff" opacity="0.16" />
        <circle cx="104" cy="30" r="22" fill={option.accent} opacity="0.35" />
        <circle cx="98" cy="24" r="7" fill="#ffffff" opacity="0.5" />
        <circle cx="14" cy="94" r="14" fill={option.accent} opacity="0.3" />
        <g className="avatar-art-ring">
          <ellipse
            cx="60"
            cy="62"
            rx="52"
            ry="46"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.45"
            strokeWidth="2"
            strokeDasharray="5 8"
            strokeLinecap="round"
          />
          <circle cx="112" cy="62" r="4" fill={option.accent} />
          <circle cx="8" cy="62" r="3" fill="#ffffff" />
        </g>
        <g fill="#ffffff">
          <path className="avatar-art-sparkle" d="M20 44l1.8 4.6L26.5 50l-4.7 1.8L20 56.5l-1.8-4.7L13.5 50l4.7-1.4z" />
          <path className="avatar-art-sparkle" style={{ animationDelay: '0.9s' }} d="M100 74l1.5 3.8 3.8 1.4-3.8 1.5-1.5 3.8-1.5-3.8-3.8-1.5 3.8-1.4z" />
          <circle className="avatar-art-sparkle" style={{ animationDelay: '1.6s' }} cx="28" cy="76" r="2.4" />
        </g>

        <ellipse cx="60" cy="114" rx="34" ry="6" fill="#0f172a" opacity="0.28" />

        <HairBack option={option} />

        {/* Outfit */}
        <path d="M26 120c2-20 15-30 34-30s32 10 34 30z" fill={`url(#${outfitId})`} />
        <path d="M26 120c2-20 15-30 34-30-9 7-13 17-13 30z" fill="#ffffff" opacity="0.14" />
        <path d="M48 91l12 13 12-13-5-3H53z" fill="#ffffff" opacity="0.92" />
        {option.accessory === 'tie' && (
          <g>
            <path d="M57 96h6l-1 6h-4z" fill={option.accent} />
            <path d="M58 102h4l2 14-4 5-4-5z" fill={option.accent} opacity="0.9" />
          </g>
        )}
        {option.accessory === 'scarf' && (
          <path d="M44 90c10 7 22 7 32 0l-3 10c-8 5-18 5-26 0z" fill={option.accent} />
        )}
        <circle cx="60" cy="112" r="3" fill="#ffffff" opacity="0.85" />

        {/* Neck + ears + face */}
        <rect x="52" y="76" width="16" height="16" rx="6" fill={option.skinShade} />
        <circle cx="36" cy="58" r="6.5" fill={option.skin} />
        <circle cx="84" cy="58" r="6.5" fill={option.skin} />
        <ellipse cx="60" cy="55" rx="25" ry="28" fill={`url(#${skinId})`} />
        <ellipse cx="48" cy="40" rx="11" ry="7" fill="#ffffff" opacity="0.28" />

        {/* Face */}
        <path d="M42 49q6-4 12-1M66 48q6-3 12 1" stroke="#3f2a1d" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        <g className="avatar-art-eye">
          <ellipse cx="49" cy="56" rx="3.4" ry="4.4" fill="#1f2430" />
          <ellipse cx="71" cy="56" rx="3.4" ry="4.4" fill="#1f2430" />
          <circle cx="50.2" cy="54.4" r="1.2" fill="#ffffff" />
          <circle cx="72.2" cy="54.4" r="1.2" fill="#ffffff" />
        </g>
        <path d="M60 58q-2.5 6 1.5 7.5" stroke={option.skinShade} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <path d="M50 71q10 8 20 0" stroke="#9a3412" strokeWidth="3.2" strokeLinecap="round" fill="none" />
        <circle cx="42" cy="67" r="4.6" fill="#fb7185" opacity="0.5" />
        <circle cx="78" cy="67" r="4.6" fill="#fb7185" opacity="0.5" />

        <HairTop option={option} />
        <Accessory option={option} />

        {/* Gloss shine sweep */}
        <rect className="avatar-art-shine" x="-30" y="-10" width="26" height="150" fill="#ffffff" opacity="0.16" transform="rotate(18 0 60)" />
        <rect x="0" y="0" width="120" height="120" rx="26" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2" />
      </g>
    </svg>
  );
};
