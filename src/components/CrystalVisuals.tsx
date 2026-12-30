import React, { useState } from 'react';

interface CrystalIconProps {
  src: string;
  alt: string;
  fallback: React.ReactNode;
  className?: string;
}

/**
 * Renders a 3D crystal liquid-glass illustration with a guaranteed graceful fallback
 * if the image fails to load offline or in restricted environments.
 */
export const CrystalAsset: React.FC<CrystalIconProps> = ({ src, alt, fallback, className = 'w-12 h-12' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} shrink-0 rounded-2xl bg-gradient-to-br from-[#DFF5FF] to-[#75CFF0]/60 border border-white/90 dark:from-[#123B56] dark:to-[#0D78AD]/60 dark:border-[#75CFF0]/30 flex items-center justify-center text-[#0D78AD] dark:text-[#75CFF0] shadow-sm`}
      >
        {fallback}
      </div>
    );
  }

  return (
    <div
      className={`${className} shrink-0 overflow-hidden rounded-2xl border border-white/90 dark:border-[#75CFF0]/40 bg-white dark:bg-[#0D2F47] shadow-[0_8px_20px_-8px_rgba(54,185,232,0.45)] dark:shadow-[0_10px_24px_-8px_rgba(54,185,232,0.35)] ring-1 ring-[#75CFF0]/15 dark:ring-[#75CFF0]/30`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover dark:brightness-[0.88] dark:contrast-[1.06] dark:saturate-[1.12] transition-transform duration-300 group-hover:scale-105"
        loading="lazy"
      />
    </div>
  );
};

/**
 * Triggers a realistic expanding water-ripple overlay on click for crystal buttons.
 */
export function triggerWaterRipple(e: React.MouseEvent<HTMLElement>): void {
  const target = e.currentTarget;
  const rect = target.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  const x = e.clientX - rect.left - size / 2;
  const y = e.clientY - rect.top - size / 2;

  const wave = document.createElement('span');
  wave.className = 'ripple-wave';
  wave.style.width = `${size}px`;
  wave.style.height = `${size}px`;
  wave.style.left = `${x}px`;
  wave.style.top = `${y}px`;
  target.appendChild(wave);
  window.setTimeout(() => wave.remove(), 620);
}
