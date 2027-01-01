import React from 'react';

/**
 * LandingArtBackground — light accent layer over the landing's
 * full-screen 3D scene (SectionArtBackground, view="landing").
 * Only a dotted grid, two soft colour glows and slow dashed orbit
 * rings, so the realistic animated background stays the hero.
 * Decorative only: aria-hidden + pointer-events none, and all motion
 * stops under prefers-reduced-motion (see src/landing.css).
 */
export const LandingArtBackground: React.FC = () => (
  <div aria-hidden="true" className="lp-artbg">
    <div className="lp-dots" />
    <div className="lp-blob lp-blob-a" />
    <div className="lp-blob lp-blob-b" />
    <div className="lp-ring lp-ring-a" />
    <div className="lp-ring lp-ring-b" />
    <div className="lp-ring3d lp-ring3d-a" />
    <div className="lp-ring3d lp-ring3d-b" />
    <div className="lp-orbit lp-orbit-a"><span className="lp-orbit-orb" /></div>
    <div className="lp-orbit lp-orbit-b"><span className="lp-orbit-orb" /></div>
    <div className="lp-shine-sweep" />
    {/* v8: warm amber/teal library glow behind the hero book scene */}
    <div className="landing-warm-glow landing-warm-glow-a" />
    <div className="landing-warm-glow landing-warm-glow-b" />
  </div>
);

export default LandingArtBackground;
