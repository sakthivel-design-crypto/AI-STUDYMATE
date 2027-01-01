import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Visual3D — small shared 3D visual primitives for AI StudyMate.
 *
 * - `Asset3D`: a glass-framed 3D icon image that tilts in 3D
 *   toward the pointer, floats gently, and falls back to a provided
 *   node (usually a Lucide icon) if the image fails to load.
 * - `triggerWaterRipple`: drop-in `onClick` handler that spawns an
 *   expanding water-ripple span at the click point.
 */

export interface Asset3DProps {
  src: string;
  alt: string;
  fallback: React.ReactNode;
  className?: string;
}

const MAX_TILT_DEG = 8;

export const Asset3D: React.FC<Asset3DProps> = ({
  src,
  alt,
  fallback,
  className = '',
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; active: boolean }>({
    rx: 0,
    ry: 0,
    active: false,
  });

  // A new src deserves a fresh chance to load.
  useEffect(() => {
    setFailed(false);
  }, [src]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const frame = frameRef.current;
    // Tilt is a mouse nicety only: never on touch/coarse pointers (taps
    // must stay stable), and never when the user prefers reduced motion.
    if (!frame || event.pointerType !== 'mouse') return;
    if (
      typeof window !== 'undefined' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const rect = frame.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const px = (event.clientX - rect.left) / rect.width - 0.5; // -0.5 … 0.5
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      setTilt({ rx: -py * MAX_TILT_DEG, ry: px * MAX_TILT_DEG, active: true });
    });
  }, []);

  const handlePointerLeave = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    setTilt({ rx: 0, ry: 0, active: false });
  }, []);

  return (
    <div
      className={`perspective-1000 ${className}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div
        ref={frameRef}
        className="glass-droplet preserve-3d relative flex h-full w-full items-center justify-center overflow-hidden rounded-[28%] theme-accent-text"
        style={{
          transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateZ(0) scale(${tilt.active ? 1.02 : 1})`,
          transition: tilt.active
            ? 'transform 90ms ease-out'
            : 'transform 550ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Inner accent glow */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_90%_at_30%_18%,rgba(255,255,255,0.75),transparent_55%),radial-gradient(80%_80%_at_75%_90%,var(--accent-soft),transparent_60%)]"
        />

        {failed ? (
          <span
            role="img"
            aria-label={alt}
            className="relative z-10 flex items-center justify-center [transform:translateZ(22px)]"
          >
            {fallback}
          </span>
        ) : (
          <img decoding="async"
            src={src}
            alt={alt}
            draggable={false}
            loading="lazy"
            onError={() => setFailed(true)}
            className="animate-float-slow relative z-10 h-[82%] w-[82%] object-contain drop-shadow-[0_10px_16px_var(--accent-glow)] [transform:translateZ(22px)]"
          />
        )}

        {/* Travelling shine sweep */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(115deg,transparent_32%,rgba(255,255,255,0.55)_48%,var(--accent-soft)_54%,transparent_70%)] bg-[length:250%_100%] transition-[background-position] duration-700 ease-out"
          style={{ backgroundPosition: tilt.active ? '-120% 0' : '120% 0' }}
        />
        {/* Specular highlight dot */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[16%] top-[10%] z-20 h-[22%] w-[34%] rounded-full bg-white/70 blur-[6px]"
        />
      </div>
    </div>
  );
};

/**
 * Water-ripple click effect, usable directly as a button's onClick:
 *
 *   <button onClick={triggerWaterRipple}>…</button>
 *
 * It never calls preventDefault/stopPropagation, so form submission and
 * any other handlers keep working exactly as before.
 */
export function triggerWaterRipple(event: React.MouseEvent<HTMLElement>): void {
  const host = event.currentTarget;
  if (!host) return;

  // Respect users who asked for reduced motion.
  if (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }

  // Make sure the ripple is positioned/clipped correctly without
  // clobbering layout the caller already set up.
  const computed = window.getComputedStyle(host);
  if (computed.position === 'static') {
    host.classList.add('ripple-host');
  } else if (computed.overflow !== 'hidden') {
    host.classList.add('ripple-host');
  }

  const rect = host.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2.2;
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;

  const ripple = document.createElement('span');
  ripple.className = 'water-ripple';
  ripple.setAttribute('aria-hidden', 'true');
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  // Keyboard-activated clicks report clientX/Y as 0 — ripple from centre.
  ripple.style.left = `${event.clientX === 0 && event.clientY === 0 ? rect.width / 2 : x}px`;
  ripple.style.top = `${event.clientY === 0 && event.clientX === 0 ? rect.height / 2 : y}px`;

  host.appendChild(ripple);

  const cleanup = (): void => {
    ripple.removeEventListener('animationend', cleanup);
    ripple.remove();
  };
  ripple.addEventListener('animationend', cleanup);
  // Safety net in case the animation never fires (e.g. display:none).
  window.setTimeout(cleanup, 900);
}

export default Asset3D;
