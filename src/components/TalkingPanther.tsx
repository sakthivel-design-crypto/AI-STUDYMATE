import React, { useEffect, useRef, useState } from 'react';
import { PawPrint, Play, Rotate3d, Square, Volume2, VolumeX } from 'lucide-react';
import pantherRockImg from '../assets/images/black_panther_rock.jpg';
import pantherAngle045Img from '../assets/images/black_panther_angle_045.jpg';
import pantherAngle090Img from '../assets/images/black_panther_angle_090.jpg';
import pantherAngle135Img from '../assets/images/black_panther_angle_135.jpg';
import pantherAngle180Img from '../assets/images/black_panther_angle_180.jpg';

/**
 * Turntable frames every 45 degrees. The 225/270/315 views reuse the
 * 135/90/45 artwork mirrored statically (scaleX(-1) baked into that
 * frame's transform) — that is the correct opposite-side view, reached
 * by crossfading through the back/front, never by flipping the front
 * portrait with rotateY (which read as a mirror flip).
 */
const TURNTABLE_FRAMES: Array<{ angle: number; src: string; mirrored: boolean }> = [
  { angle: 0, src: pantherRockImg, mirrored: false },
  { angle: 45, src: pantherAngle045Img, mirrored: false },
  { angle: 90, src: pantherAngle090Img, mirrored: false },
  { angle: 135, src: pantherAngle135Img, mirrored: false },
  { angle: 180, src: pantherAngle180Img, mirrored: false },
  { angle: 225, src: pantherAngle135Img, mirrored: true },
  { angle: 270, src: pantherAngle090Img, mirrored: true },
  { angle: 315, src: pantherAngle045Img, mirrored: true },
];

/**
 * TalkingPanther — v10 living Black Panther hero (true turntable).
 *
 * Original generated portrait (1000x750, exactly 4:3): realistic black
 * panther sitting on a rock, deep-blue night, orange rim light, glowing
 * amber eyes. The hero background is a plain deep-blue gradient/vignette
 * only — no classroom/circuit/icon decorations — and the portrait edges
 * are feather-masked into it so only the panther shows.
 *
 * 3D interaction: drag/swipe horizontally to rotate the panther
 * through a true 360-degree turntable — generated angle views of the
 * same panther (front / 45 / profile / 135 / back, mirrored for the
 * opposite side) crossfade by drag angle with a small rotateY/scaleX
 * lean and rim-light shading between frames, so it never reads as a
 * mirrored flip. Drag any amount, multiple turns, with inertia on
 * release; the 360° button spins one full turn. Single tap (260ms
 * disambiguation) roars + greets, double-tap jumps. Face layers
 * (jaw/eyes) fade out as he turns away and he eases back to front
 * after a few idle seconds (sooner while speaking).
 *
 * Alive layers, all inside the rotating stage so they stay glued to the
 * face: breathing, head sway, occasional look-around, JS-driven eye
 * blink lids (more often while speaking), eye-glow flare, and a jaw
 * layer (duplicate portrait clipped to the lower muzzle) driven by a
 * speech-like syllable oscillation + TTS boundary pulses.
 * Face anchors in image %: eyes ~(46.1, 20.8) & (54.2, 20.8),
 * nose ~(50.2, 29.5), mouth ~(50.2, 33.4), chin ~(50.2, 37).
 */

/* ------------------------------------------------------------------ */
/* Synthesized panther roar — no audio files, no copyrighted samples.  */
/* Layered: sub sine + distorted saw throat + square growl body +      */
/* formant-filtered breath noise, amplitude-wobbled like a real        */
/* big-cat growl, through a compressor so it stays tasteful.           */
/* ------------------------------------------------------------------ */

let sharedAudioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  try {
    if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
      if (sharedAudioCtx.state === 'suspended') void sharedAudioCtx.resume().catch(() => undefined);
      return sharedAudioCtx;
    }
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    sharedAudioCtx = new AudioCtor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Deep layered panther roar/growl. Returns its duration in ms so callers
 * can start speech just as the roar settles. intensity 0..1 (default 1).
 */
export function playPantherRoar(intensity = 1): number {
  const durationMs = 1650;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return 0;
    const now = ctx.currentTime;
    const dur = durationMs / 1000;
    const peak = 0.22 * Math.min(1, Math.max(0.2, intensity));

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.ratio.value = 8;
    compressor.connect(ctx.destination);

    // Double-swell envelope: attack, settle, second roar swell, decay.
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(peak * 0.85, now + 0.22);
    master.gain.linearRampToValueAtTime(peak * 0.55, now + 0.68);
    master.gain.linearRampToValueAtTime(peak, now + 1.02);
    master.gain.setValueAtTime(peak, now + dur - 0.42);
    master.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    master.connect(compressor);

    const stopAt = now + dur + 0.05;
    const sources: AudioScheduledSourceNode[] = [];

    const addOscLayer = (opts: {
      type: OscillatorType;
      from: number;
      to: number;
      filterType: BiquadFilterType;
      filterFrom: number;
      filterTo?: number;
      gain: number;
      distort?: boolean;
      amHz?: number;
      amDepth?: number;
    }) => {
      const osc = ctx.createOscillator();
      osc.type = opts.type;
      osc.frequency.setValueAtTime(opts.from, now);
      osc.frequency.exponentialRampToValueAtTime(opts.to, now + dur);
      let head: AudioNode = osc;
      if (opts.distort) {
        // Tanh waveshaper = gritty throat harmonics a phone speaker can hear.
        const shaper = ctx.createWaveShaper();
        const curve = new Float32Array(256);
        for (let i = 0; i < 256; i += 1) {
          const x = (i / 128) - 1;
          curve[i] = Math.tanh(2.6 * x);
        }
        shaper.curve = curve;
        osc.connect(shaper);
        head = shaper;
      }
      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType;
      filter.frequency.setValueAtTime(opts.filterFrom, now);
      if (opts.filterTo) filter.frequency.exponentialRampToValueAtTime(opts.filterTo, now + dur);
      const gain = ctx.createGain();
      gain.gain.value = opts.gain;
      if (opts.amHz) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = opts.amHz;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = opts.amDepth ?? opts.gain * 0.5;
        lfo.connect(lfoGain).connect(gain.gain);
        lfo.start(now);
        lfo.stop(stopAt);
        sources.push(lfo);
      }
      head.connect(filter).connect(gain).connect(master);
      osc.start(now);
      osc.stop(stopAt);
      sources.push(osc);
    };

    // Sub-bass chest rumble (felt on good speakers).
    addOscLayer({ type: 'sine', from: 58, to: 34, filterType: 'lowpass', filterFrom: 140, gain: 0.95 });
    // Distorted saw throat — the audible growl body, wobbled at 23 Hz.
    addOscLayer({
      type: 'sawtooth', from: 88, to: 46, filterType: 'lowpass',
      filterFrom: 360, filterTo: 180, gain: 0.5, distort: true, amHz: 23, amDepth: 0.28,
    });
    // Square undertone an octave-ish below for weight.
    addOscLayer({
      type: 'square', from: 45, to: 30, filterType: 'lowpass',
      filterFrom: 170, gain: 0.32, amHz: 19, amDepth: 0.14,
    });

    // Breath / formant noise layers.
    const noiseBuffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      // Slightly pinkened noise reads as breath, not static.
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 2.4;
    }
    const addNoiseLayer = (opts: {
      type: BiquadFilterType; from: number; to: number; q: number; gain: number; amHz?: number;
    }) => {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = opts.type;
      filter.Q.value = opts.q;
      filter.frequency.setValueAtTime(opts.from, now);
      filter.frequency.exponentialRampToValueAtTime(opts.to, now + dur);
      const gain = ctx.createGain();
      gain.gain.value = opts.gain;
      if (opts.amHz) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = opts.amHz;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = opts.gain * 0.55;
        lfo.connect(lfoGain).connect(gain.gain);
        lfo.start(now);
        lfo.stop(stopAt);
        sources.push(lfo);
      }
      noise.connect(filter).connect(gain).connect(master);
      noise.start(now);
      noise.stop(stopAt);
      sources.push(noise);
    };
    addNoiseLayer({ type: 'bandpass', from: 520, to: 235, q: 1.1, gain: 0.55, amHz: 17 });
    addNoiseLayer({ type: 'bandpass', from: 1180, to: 640, q: 2.4, gain: 0.14, amHz: 23 });
    addNoiseLayer({ type: 'highpass', from: 2400, to: 1600, q: 0.7, gain: 0.035 });

    window.setTimeout(() => {
      sources.forEach((s) => { try { s.disconnect(); } catch { /* already gone */ } });
      try { master.disconnect(); compressor.disconnect(); } catch { /* already gone */ }
    }, durationMs + 250);
    return durationMs;
  } catch {
    return 0;
  }
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

const PANTHER_CSS = `
.tp-stage {
  position: absolute; inset: 0; margin: auto;
  width: 100%; aspect-ratio: 4 / 3; max-height: 100%;
}
@supports (width: 1cqw) {
  .tp-stage { width: min(100cqw, 133.333cqh); max-height: none; }
}
.tp-feather {
  -webkit-mask-image: radial-gradient(ellipse 74% 74% at 50% 46%, #000 60%, transparent 98%);
  mask-image: radial-gradient(ellipse 74% 74% at 50% 46%, #000 60%, transparent 98%);
}
@keyframes tp-ring { 0% { transform: translate(-50%,-50%) scale(0.22); opacity: 0.75; } 100% { transform: translate(-50%,-50%) scale(2.1); opacity: 0; } }
@keyframes tp-eq { 0%,100% { transform: scaleY(0.3); } 50% { transform: scaleY(1); } }
@keyframes tp-hint { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
@keyframes tp-land-ring {
  0% { transform: translate(-50%,-50%) scaleX(0.25) scaleY(0.1); opacity: 0.9; }
  100% { transform: translate(-50%,-50%) scaleX(1.6) scaleY(0.42); opacity: 0; }
}
@keyframes tp-dust {
  0% { transform: translate(-50%,-50%) translate(0,0) scale(0.5); opacity: 0.85; }
  100% { transform: translate(-50%,-50%) translate(var(--dx), var(--dy)) scale(1.7); opacity: 0; }
}
.tp-ring { animation: tp-ring 1.8s ease-out infinite; }
.tp-ring-burst { animation: tp-ring 1.15s ease-out 1 both; }
.tp-eq-bar { transform-origin: bottom; animation: tp-eq 0.65s ease-in-out infinite; }
.tp-hint { animation: tp-hint 2.4s ease-in-out infinite; }
.tp-land-ring { animation: tp-land-ring 0.85s ease-out 1 both; }
.tp-dust { animation: tp-dust 0.85s ease-out 1 both; }
.tp-lid { transform-origin: 50% 0%; transform: scaleY(0); will-change: transform; }
.tp-jaw {
  clip-path: polygon(45.8% 32.2%, 48% 33.1%, 50.2% 33.4%, 52.4% 33.1%, 54.6% 32.2%, 55.2% 34.6%, 53.6% 36.8%, 50.2% 37.6%, 46.8% 36.8%, 45.2% 34.6%);
  -webkit-mask-image: radial-gradient(ellipse 6.5% 4.2% at 50.2% 34.8%, #000 58%, transparent 90%);
  mask-image: radial-gradient(ellipse 6.5% 4.2% at 50.2% 34.8%, #000 58%, transparent 90%);
  transform-origin: 50.2% 32.6%;
  will-change: transform;
}
@media (prefers-reduced-motion: reduce) {
  .tp-ring, .tp-ring-burst, .tp-eq-bar, .tp-hint, .tp-land-ring, .tp-dust { animation: none; opacity: 0; }
}
`;

const DUST: Array<{ dx: string; dy: string; size: number; delay: string }> = [
  { dx: '-72px', dy: '-14px', size: 14, delay: '0s' },
  { dx: '-44px', dy: '-30px', size: 10, delay: '0.05s' },
  { dx: '-16px', dy: '-38px', size: 12, delay: '0.02s' },
  { dx: '18px', dy: '-36px', size: 11, delay: '0.06s' },
  { dx: '46px', dy: '-28px', size: 13, delay: '0.03s' },
  { dx: '74px', dy: '-12px', size: 15, delay: '0s' },
];

export interface TalkingPantherProps {
  speaking: boolean;
  thinking: boolean;
  listening: boolean;
  soundOn: boolean;
  canReplay: boolean;
  statusText: string;
  /** Incremented by the parent on every TTS word-boundary event. */
  speechPulseRef?: { current: number };
  onToggleSound: () => void;
  onStopSpeaking: () => void;
  onReplay: () => void;
  /** Fired on tap / double-tap: parent plays the roar + spoken greeting. */
  onPantherTap: () => void;
}

export const TalkingPanther: React.FC<TalkingPantherProps> = ({
  speaking,
  thinking,
  listening,
  soundOn,
  canReplay,
  statusText,
  speechPulseRef,
  onToggleSound,
  onStopSpeaking,
  onReplay,
  onPantherTap,
}) => {
  const rotRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const jawRef = useRef<HTMLImageElement | null>(null);
  const cavityRef = useRef<HTMLDivElement | null>(null);
  const mouthGlowRef = useRef<HTMLDivElement | null>(null);
  const eyeGlowRef = useRef<HTMLDivElement | null>(null);
  const lidLRef = useRef<HTMLSpanElement | null>(null);
  const lidRRef = useRef<HTMLSpanElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const eqRef = useRef<HTMLDivElement | null>(null);
  const frameRefs = useRef<Array<HTMLImageElement | null>>([]);
  const faceRef = useRef<HTMLDivElement | null>(null);
  const shadeRef = useRef<HTMLDivElement | null>(null);
  const pawLRef = useRef<HTMLDivElement | null>(null);
  const pawRRef = useRef<HTMLDivElement | null>(null);
  const tailRef = useRef<HTMLDivElement | null>(null);
  const [flare, setFlare] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [landingKey, setLandingKey] = useState(0);

  // Mutable animation/interaction state read by the rAF loop.
  const animRef = useRef({
    speaking: false,
    thinking: false,
    jaw: 0,
    pulse: 0,
    pulseSeen: 0,
    roarUntil: 0,
    tapAt: 0,
    px: 0, py: 0, tx: 0, ty: 0,
    stageH: 460,
    reduced: false,
    // 360 rotation
    rot: 0,
    dragging: false,
    dragMoved: false,
    downX: 0, downY: 0, downAt: 0, lastX: 0, lastAt: 0, vel: 0,
    spinFrom: 0, spinTo: 0, spinStart: 0, spinDur: 0,
    idleReturnAt: 0,
    inertia: false,
    degPerPx: 0.45,
    lastMoveAt: 0,
    lastInteractAt: 0,
    // jump
    jumpStart: 0,
    landed: true,
    // look-around + blink
    lookX: 0, lookY: 0, lookTx: 0, lookTy: 0, nextLookAt: 0, lookUntil: 0,
    blinkStart: 0, nextBlinkAt: 0,
    // tap disambiguation
    lastTapAt: 0,
    singleTimer: 0,
    flareTimer: 0,
  });
  animRef.current.speaking = speaking;
  animRef.current.thinking = thinking;

  useEffect(() => {
    const anim = animRef.current;
    anim.reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    anim.nextBlinkAt = performance.now() + 1800;
    anim.nextLookAt = performance.now() + 3500;
    const measure = () => {
      if (rotRef.current) anim.stageH = rotRef.current.clientHeight || anim.stageH;
    };
    measure();
    window.addEventListener('resize', measure);

    let raf = 0;
    let last = performance.now();
    const tick = (nowMs: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      const t = nowMs / 1000;

      /* ----- turntable: inertia coast, 360 spin, idle return ----- */
      if (anim.inertia && !anim.dragging && anim.spinDur === 0) {
        // Free coast after a flick: any amount, multiple turns, decaying.
        anim.rot += anim.vel * dt;
        anim.vel *= Math.exp(-dt * 1.35);
        if (Math.abs(anim.vel) < 14) {
          anim.inertia = false;
          anim.vel = 0;
          anim.idleReturnAt = nowMs + 6000;
        }
      }
      if (anim.spinDur > 0) {
        const p = Math.min(1, (nowMs - anim.spinStart) / anim.spinDur);
        const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        anim.rot = anim.spinFrom + (anim.spinTo - anim.spinFrom) * eased;
        if (p >= 1) {
          anim.rot = anim.spinTo;
          anim.spinDur = 0;
          anim.idleReturnAt = nowMs + 6000;
        }
      } else if (!anim.dragging && !anim.inertia) {
        const distToFront = Math.abs(((anim.rot % 360) + 540) % 360 - 180);
        const idleDue = anim.idleReturnAt > 0 && nowMs > anim.idleReturnAt;
        // While speaking, come back sooner so the jaw/eyes are visible.
        const speakingDue =
          anim.speaking && distToFront > 35 && nowMs - anim.lastInteractAt > 2500;
        if ((idleDue || speakingDue) && distToFront > 2) {
          anim.spinFrom = anim.rot;
          anim.spinTo = Math.round(anim.rot / 360) * 360;
          anim.spinStart = nowMs;
          anim.spinDur = anim.reduced ? 1 : Math.min(1100, 450 + distToFront * 3.5);
          anim.idleReturnAt = 0;
        }
      }
      const rotRad = (anim.rot * Math.PI) / 180;
      const facing = Math.abs(Math.cos(rotRad)); // 1 front/back, 0 profile
      const normRot = ((anim.rot % 360) + 360) % 360;

      /* ----- turntable frames: crossfade the two nearest angle views,
         each leaning (small rotateY/scaleX + shading) toward the drag
         angle so motion reads as turning, never as a mirror flip. ----- */
      const seg = Math.floor(normRot / 45) % 8;
      const segT = (normRot - seg * 45) / 45;
      const blend = segT * segT * (3 - 2 * segT); // smoothstep
      for (let i = 0; i < TURNTABLE_FRAMES.length; i += 1) {
        const el = frameRefs.current[i];
        if (!el) continue;
        const frame = TURNTABLE_FRAMES[i];
        const isBase = i === seg;
        const isNext = i === (seg + 1) % 8;
        const opacity = isBase ? 1 : isNext ? blend : 0;
        el.style.opacity = String(opacity);
        el.style.visibility = opacity > 0.001 ? 'visible' : 'hidden';
        if (opacity <= 0.001) continue;
        // Signed offset of this frame from the current angle, -45..45.
        let offset = normRot - frame.angle;
        if (offset > 180) offset -= 360;
        if (offset < -180) offset += 360;
        const lean = anim.reduced ? 0 : offset * 0.32;
        const squash = 1 - Math.abs(offset) * 0.0011;
        const shift = anim.reduced ? 0 : Math.sin((offset * Math.PI) / 180) * 1.6;
        const bright = 0.94 + 0.06 * Math.cos((frame.angle * Math.PI) / 180);
        el.style.transform =
          `translateX(${shift.toFixed(2)}%) rotateY(${lean.toFixed(2)}deg) ` +
          `scaleX(${((frame.mirrored ? -1 : 1) * squash).toFixed(4)})`;
        el.style.filter = `brightness(${bright.toFixed(3)})`;
        el.style.zIndex = isNext ? '2' : '1';
      }
      // Rim-light sweep that travels with the turn.
      if (shadeRef.current) {
        shadeRef.current.style.transform =
          `translateX(${(Math.sin(rotRad) * 34).toFixed(1)}%)`;
        shadeRef.current.style.opacity = String(0.1 + (1 - facing) * 0.16);
      }
      // Face layers (jaw/eyes/rings) only exist on the front view.
      if (faceRef.current) {
        const distFront = Math.min(normRot, 360 - normRot);
        const faceOpacity = Math.max(0, Math.min(1, 1 - distFront / 42));
        faceRef.current.style.opacity = String(Math.pow(faceOpacity, 1.5));
        faceRef.current.style.visibility = faceOpacity > 0.01 ? 'visible' : 'hidden';
      }

      /* ----- jump arc ----- */
      let jumpY = 0;
      let jumpScale = 1;
      let jumpTilt = 0;
      let air = 0;
      if (anim.jumpStart > 0) {
        const p = (nowMs - anim.jumpStart) / 920;
        if (p >= 1) {
          anim.jumpStart = 0;
          if (!anim.landed) {
            anim.landed = true;
            setLandingKey((k) => k + 1);
          }
        } else {
          air = Math.sin(p * Math.PI);
          jumpY = -air * anim.stageH * 0.17;
          jumpScale = 1 + air * 0.055;
          jumpTilt = Math.sin(p * Math.PI * 2) * -3.2;
          if (p > 0.82 && !anim.landed) {
            anim.landed = true;
            setLandingKey((k) => k + 1);
          }
        }
      }

      if (rotRef.current) {
        // NOTE: no rotateY(anim.rot) here — that flipped/mirrored the
        // single front portrait. Turning is done by the frame crossfade.
        const presenting = !anim.reduced && (anim.speaking || anim.thinking);
        const paceX = presenting ? Math.sin(t * 1.35) * 9 : 0;
        const paceRot = presenting ? Math.sin(t * 1.35 + 0.6) * 1.15 : 0;
        rotRef.current.style.transform =
          `translate3d(${paceX.toFixed(2)}px, ${jumpY.toFixed(2)}px, 0) ` +
          `rotate(${paceRot.toFixed(3)}deg) rotateX(${jumpTilt.toFixed(2)}deg) scale(${jumpScale.toFixed(4)})`;
        // Presenter paw gestures: alternate paw lifts like a human
        // presenter emphasising points, synced to speech rhythm.
        const pawAmp = presenting ? 1 : 0;
        if (pawLRef.current) {
          const lift = Math.max(0, Math.sin(t * 2.7)) * pawAmp;
          pawLRef.current.style.opacity = String(0.25 + lift * 0.65);
          pawLRef.current.style.transform =
            `translate3d(${(lift * -10).toFixed(1)}px, ${(lift * -26).toFixed(1)}px, 0) rotate(${(lift * -16).toFixed(1)}deg) scale(${(1 + lift * 0.12).toFixed(3)})`;
        }
        if (pawRRef.current) {
          const lift = Math.max(0, Math.sin(t * 2.7 + Math.PI)) * pawAmp;
          pawRRef.current.style.opacity = String(0.25 + lift * 0.65);
          pawRRef.current.style.transform =
            `translate3d(${(lift * 10).toFixed(1)}px, ${(lift * -26).toFixed(1)}px, 0) rotate(${(lift * 16).toFixed(1)}deg) scale(${(1 + lift * 0.12).toFixed(3)})`;
        }
        if (tailRef.current) {
          const wag = presenting ? Math.sin(t * 3.4) * 14 : Math.sin(t * 0.9) * 4;
          tailRef.current.style.opacity = anim.reduced ? '0.35' : '0.8';
          tailRef.current.style.transform = `rotate(${wag.toFixed(2)}deg)`;
        }
      }
      if (shadowRef.current) {
        const sx = -Math.sin(rotRad) * 26;
        const ss = (0.72 + facing * 0.28) * (1 - air * 0.38);
        shadowRef.current.style.transform =
          `translate(calc(-50% + ${sx.toFixed(1)}px), 0) scale(${ss.toFixed(3)}, 1)`;
        shadowRef.current.style.opacity = String(0.85 - air * 0.45);
      }
      if (glowRef.current) {
        glowRef.current.style.transform =
          `translate(calc(-50% + ${(-Math.sin(rotRad) * 20).toFixed(1)}px), -50%) scale(${(0.92 + facing * 0.12 + air * 0.08).toFixed(3)})`;
      }

      /* ----- jaw / mouth ----- */
      const pulseCount = speechPulseRef?.current ?? 0;
      if (pulseCount !== anim.pulseSeen) {
        anim.pulseSeen = pulseCount;
        anim.pulse = 1;
      }
      anim.pulse *= Math.exp(-dt * 6.5);

      const roaring = nowMs < anim.roarUntil;
      let target = 0;
      if (anim.reduced) {
        target = roaring ? 0.7 : anim.speaking ? 0.35 : 0;
      } else if (roaring) {
        target = 0.92 + 0.08 * Math.sin(t * 31);
      } else if (anim.speaking) {
        const gate = Math.min(1, Math.max(0, Math.sin(t * 1.12 + Math.sin(t * 0.43) * 1.7) + 0.42));
        const syllable = Math.abs(Math.sin(t * 6.3 + 1.7 * Math.sin(t * 2.9)));
        const flutter = Math.abs(Math.sin(t * 10.9 + 1.1));
        target = Math.min(
          1,
          0.1 + 0.78 * syllable * (0.35 + 0.65 * gate) + 0.16 * flutter * gate + anim.pulse * 0.38
        );
      } else if (anim.thinking) {
        target = 0.06 + 0.035 * Math.sin(t * 2.1);
      }
      const speed = target > anim.jaw ? 24 : 15;
      anim.jaw += (target - anim.jaw) * Math.min(1, dt * speed);
      const jaw = anim.jaw;

      if (jawRef.current) {
        const jawPx = jaw * anim.stageH * 0.022;
        jawRef.current.style.transform =
          `translate3d(0, ${jawPx.toFixed(2)}px, 0) rotate(${(jaw * 1.1).toFixed(3)}deg)`;
      }
      if (cavityRef.current) {
        cavityRef.current.style.transform = `scaleY(${(0.06 + jaw * 1.05).toFixed(3)})`;
        cavityRef.current.style.opacity = String(Math.min(1, jaw * 1.7));
      }
      if (mouthGlowRef.current) {
        mouthGlowRef.current.style.opacity = String(
          anim.speaking || roaring ? 0.12 + jaw * 0.45 : jaw * 0.18
        );
      }
      if (eqRef.current) {
        eqRef.current.style.transform = `scaleY(${(0.5 + jaw * 0.75).toFixed(3)})`;
      }

      /* ----- blinking (more often while speaking) + eye glow ----- */
      if (anim.blinkStart === 0 && nowMs >= anim.nextBlinkAt) {
        anim.blinkStart = nowMs;
      }
      let lid = 0;
      if (anim.blinkStart > 0) {
        const bp = (nowMs - anim.blinkStart) / 240;
        if (bp >= 1) {
          anim.blinkStart = 0;
          const base = anim.speaking ? 1500 : 2900;
          const spread = anim.speaking ? 1400 : 2600;
          anim.nextBlinkAt = nowMs + base + Math.random() * spread;
        } else {
          lid = Math.sin(bp * Math.PI);
        }
      }
      if (lidLRef.current) lidLRef.current.style.transform = `scaleY(${lid.toFixed(3)})`;
      if (lidRRef.current) lidRRef.current.style.transform = `scaleY(${lid.toFixed(3)})`;
      if (eyeGlowRef.current) {
        const glowBase = roaring ? 0.95 : anim.speaking ? 0.65 + 0.3 * Math.sin(t * 5.2) : 0.32;
        eyeGlowRef.current.style.opacity = String(Math.max(0, glowBase * (1 - lid)));
      }

      /* ----- look-around ----- */
      if (!anim.reduced && nowMs >= anim.nextLookAt) {
        anim.lookTx = (Math.random() * 2 - 1) * 7;
        anim.lookTy = (Math.random() * 2 - 1) * 3;
        anim.lookUntil = nowMs + 1100 + Math.random() * 700;
        anim.nextLookAt = nowMs + 5200 + Math.random() * 4200;
      }
      if (nowMs > anim.lookUntil) {
        anim.lookTx = 0;
        anim.lookTy = 0;
      }
      anim.lookX += (anim.lookTx - anim.lookX) * Math.min(1, dt * 3.2);
      anim.lookY += (anim.lookTy - anim.lookY) * Math.min(1, dt * 3.2);

      /* ----- head: breathing + sway + bob + tap dip + parallax ----- */
      anim.px += (anim.tx - anim.px) * Math.min(1, dt * 5);
      anim.py += (anim.ty - anim.py) * Math.min(1, dt * 5);
      if (headRef.current) {
        if (anim.reduced) {
          headRef.current.style.transform = 'scale(1.01)';
        } else {
          const breathe = 1.012 + 0.0075 * Math.sin(t * 1.05);
          const bob = anim.speaking || roaring
            ? Math.sin(t * 3.15) * 3.4 - jaw * 2.4
            : Math.sin(t * 0.9) * 1.2;
          const sinceTap = (nowMs - anim.tapAt) / 1000;
          const dip = anim.tapAt && sinceTap < 0.65 ? Math.sin((sinceTap / 0.65) * Math.PI) * 5 : 0;
          const sway = anim.speaking || anim.thinking ? Math.sin(t * 1.9) * 0.95 : Math.sin(t * 0.55) * 0.28;
          headRef.current.style.transform =
            `translate3d(${(anim.px * 6 + anim.lookX).toFixed(2)}px, ${(bob + dip + anim.py * 4 + anim.lookY).toFixed(2)}px, 0) ` +
            `rotateX(${(-anim.py * 1.8).toFixed(3)}deg) rotateY(${(anim.px * 2.4 + anim.lookX * 0.35).toFixed(3)}deg) ` +
            `rotate(${(sway + anim.px * 0.5).toFixed(3)}deg) scale(${breathe.toFixed(4)})`;
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      window.clearTimeout(anim.singleTimer);
      window.clearTimeout(anim.flareTimer);
    };
    // speechPulseRef is a stable ref object from the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** One full 360-degree turn from wherever he currently faces. */
  const startSpin = (direction: 1 | -1, durationMs = 1600) => {
    const anim = animRef.current;
    anim.inertia = false;
    anim.vel = 0;
    anim.spinFrom = anim.rot;
    anim.spinTo = anim.rot + direction * 360;
    anim.spinStart = performance.now();
    anim.spinDur = anim.reduced ? 1 : durationMs;
    anim.idleReturnAt = 0;
    anim.lastInteractAt = performance.now();
  };

  const fireRoar = () => {
    const anim = animRef.current;
    anim.roarUntil = performance.now() + 1500;
    anim.tapAt = performance.now();
    setFlare(true);
    setBurstKey((k) => k + 1);
    window.clearTimeout(anim.flareTimer);
    anim.flareTimer = window.setTimeout(() => setFlare(false), 1700);
    onPantherTap();
  };

  const fireJump = () => {
    const anim = animRef.current;
    if (!anim.reduced) {
      anim.jumpStart = performance.now();
      anim.landed = false;
    }
    fireRoar();
  };

  /* Tap disambiguation: single tap waits ~260ms so a double-tap can
     cancel it and jump instead of roaring twice. */
  const handleTapGesture = () => {
    const anim = animRef.current;
    const now = performance.now();
    if (now - anim.lastTapAt < 340) {
      anim.lastTapAt = 0;
      window.clearTimeout(anim.singleTimer);
      fireJump();
    } else {
      anim.lastTapAt = now;
      window.clearTimeout(anim.singleTimer);
      anim.singleTimer = window.setTimeout(() => {
        anim.lastTapAt = 0;
        fireRoar();
      }, 260);
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLElement>) => {
    const anim = animRef.current;
    anim.dragging = true;
    anim.dragMoved = false;
    anim.downX = event.clientX;
    anim.downY = event.clientY;
    anim.downAt = performance.now();
    anim.lastX = event.clientX;
    anim.lastAt = performance.now();
    anim.vel = 0;
    anim.inertia = false;
    anim.spinDur = 0;
    anim.idleReturnAt = 0;
    anim.lastMoveAt = performance.now();
    anim.lastInteractAt = performance.now();
    // One full-width swipe ≈ one full turn, on phone and desktop alike.
    const width = event.currentTarget.getBoundingClientRect().width;
    anim.degPerPx = 360 / Math.max(280, width * 0.92);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* capture unsupported — drag still works inside the hero */
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const anim = animRef.current;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width && rect.height && !anim.dragging) {
      anim.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      anim.ty = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    }
    if (!anim.dragging) return;
    const dx = event.clientX - anim.lastX;
    const totalDx = event.clientX - anim.downX;
    const totalDy = event.clientY - anim.downY;
    if (Math.abs(totalDx) > 7 || Math.abs(totalDy) > 7) anim.dragMoved = true;
    const now = performance.now();
    if (anim.dragMoved && dx !== 0) {
      const dtMs = Math.max(1, now - anim.lastAt);
      // Continuous, unbounded rotation: drag any amount, many turns.
      anim.rot += dx * anim.degPerPx;
      // Smoothed angular velocity (deg/s) for inertia on release.
      const instantVel = ((dx * anim.degPerPx) / dtMs) * 1000;
      const clamped = Math.max(-1440, Math.min(1440, instantVel));
      anim.vel = anim.vel * 0.65 + clamped * 0.35;
      anim.lastMoveAt = now;
      anim.lastInteractAt = now;
    }
    anim.lastX = event.clientX;
    anim.lastAt = now;
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const anim = animRef.current;
    if (!anim.dragging) return;
    anim.dragging = false;
    const heldMs = performance.now() - anim.downAt;
    if (!anim.dragMoved && heldMs < 500) {
      handleTapGesture();
      return;
    }
    if (anim.dragMoved) {
      anim.lastInteractAt = performance.now();
      // Held still before release = no fling.
      if (performance.now() - anim.lastMoveAt > 90) anim.vel = 0;
      if (!anim.reduced && Math.abs(anim.vel) > 50) {
        // Inertia: coast freely from the release velocity, decaying.
        anim.inertia = true;
        anim.idleReturnAt = 0;
      } else {
        // Slow drag: stay at this angle, ease back to front when idle.
        anim.vel = 0;
        anim.idleReturnAt = performance.now() + 6000;
      }
    }
    void event;
  };

  const handlePointerCancel = () => {
    const anim = animRef.current;
    anim.dragging = false;
    anim.vel = 0;
    anim.inertia = false;
    if (anim.dragMoved) anim.idleReturnAt = performance.now() + 6000;
  };

  const handlePointerLeave = () => {
    animRef.current.tx = 0;
    animRef.current.ty = 0;
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const anim = animRef.current;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleTapGesture();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      anim.spinDur = 0;
      anim.inertia = false;
      anim.vel = 0;
      const step = event.shiftKey ? 90 : 30;
      anim.rot += event.key === 'ArrowRight' ? step : -step;
      anim.lastInteractAt = performance.now();
      anim.idleReturnAt = performance.now() + 6000;
    }
  };

  const active = speaking || thinking || flare;

  return (
    <header
      className="relative h-[320px] overflow-hidden rounded-3xl shadow-2xl ring-1 ring-blue-300/25 [container-type:size] [perspective:1100px] sm:h-[400px] lg:h-[430px]"
      style={{
        background:
          'radial-gradient(ellipse 90% 75% at 50% 38%, #123a7d 0%, #0a2456 42%, #04102e 74%, #020617 100%)',
      }}
      onPointerLeave={handlePointerLeave}
    >
      <style>{PANTHER_CSS}</style>

      {/* Plain deep-blue vignette only — no decorations in the hero */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 120% 100% at 50% 45%, transparent 55%, rgba(2,6,23,0.72) 100%)',
        }}
      />

      {/* Fixed 4:3 stage — face coordinates below are image percentages */}
      <div aria-hidden="true" className="tp-stage">
        {/* Layered parallax: warm glow behind, ground shadow below */}
        <div
          ref={glowRef}
          className="absolute left-1/2 top-[46%] h-[72%] w-[62%] rounded-full opacity-70 blur-3xl will-change-transform"
          style={{
            background:
              'radial-gradient(ellipse at 50% 50%, rgba(249,115,22,0.34) 0%, rgba(37,99,235,0.30) 52%, transparent 74%)',
            transform: 'translate(-50%, -50%)',
          }}
        />
        <div
          ref={shadowRef}
          className="absolute bottom-[3.5%] left-1/2 h-[6%] w-[58%] rounded-[50%] bg-black/80 blur-xl will-change-transform"
          style={{ transform: 'translate(-50%, 0)' }}
        />

        {/* Turntable panther: angle views crossfaded by drag angle */}
        <div
          ref={rotRef}
          className="absolute inset-0 will-change-transform [transform-style:preserve-3d]"
          style={{ transformOrigin: '50% 62%' }}
        >
          <div ref={headRef} className="tp-feather absolute inset-0 will-change-transform [perspective:1100px]">
            {/* Angle views (front/45/profile/135/back + mirrored opposite
                side). Opacity/lean/shading are driven per-frame in the
                rAF loop; only the two nearest views are ever visible. */}
            {TURNTABLE_FRAMES.map((frame, i) => (
              <img
                key={frame.angle}
                ref={(el) => {
                  frameRefs.current[i] = el;
                }}
                decoding="async"
                src={frame.src}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover will-change-[opacity,transform,filter]"
                style={{
                  opacity: frame.angle === 0 ? 1 : 0,
                  visibility: frame.angle === 0 ? 'visible' : 'hidden',
                  transform: frame.mirrored ? 'scaleX(-1)' : undefined,
                }}
              />
            ))}
            {/* Travelling rim-light / shading sweep while turning */}
            <div
              ref={shadeRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[3] will-change-transform"
              style={{
                opacity: 0.1,
                mixBlendMode: 'screen',
                background:
                  'linear-gradient(90deg, transparent 18%, rgba(249,115,22,0.20) 50%, transparent 82%)',
              }}
            />

            {/* Front-face layers: fade out as he turns away (faceRef) */}
            {/* Presenter paw + tail overlays (image panther: layered gestures) */}
            <div ref={tailRef} aria-hidden="true" className="pointer-events-none absolute bottom-[10%] right-[13%] z-[3] h-[34%] w-[7%] origin-bottom will-change-transform" style={{ opacity: 0.8 }}>
              <svg viewBox="0 0 40 160" className="h-full w-full" fill="none">
                <path d="M20 158 C 34 110, 36 60, 22 8" stroke="#0b1220" strokeWidth="13" strokeLinecap="round" />
                <path d="M20 158 C 34 110, 36 60, 22 8" stroke="rgba(249,115,22,0.55)" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </div>
            <div ref={pawLRef} aria-hidden="true" className="pointer-events-none absolute bottom-[9%] left-[33%] z-[5] h-[11%] w-[13%] rounded-[50%] will-change-transform" style={{ opacity: 0.25, background: 'radial-gradient(ellipse at 50% 40%, rgba(30,41,59,0.95), rgba(2,6,23,0.92) 62%, transparent 78%)', boxShadow: 'inset 0 -6px 14px rgba(249,115,22,0.35), 0 10px 22px rgba(0,0,0,0.45)' }} />
            <div ref={pawRRef} aria-hidden="true" className="pointer-events-none absolute bottom-[9%] right-[33%] z-[5] h-[11%] w-[13%] rounded-[50%] will-change-transform" style={{ opacity: 0.25, background: 'radial-gradient(ellipse at 50% 40%, rgba(30,41,59,0.95), rgba(2,6,23,0.92) 62%, transparent 78%)', boxShadow: 'inset 0 -6px 14px rgba(249,115,22,0.35), 0 10px 22px rgba(0,0,0,0.45)' }} />
            <div ref={faceRef} className="absolute inset-0 z-[4]">

            {/* Eye glow flare (amber, matches the portrait) */}
            <div ref={eyeGlowRef} className="absolute inset-0 opacity-30">
              <span className="absolute left-[44.7%] top-[19.5%] h-[3.2%] w-[2.9%] rounded-full bg-orange-400/80 blur-[6px]" />
              <span className="absolute left-[52.8%] top-[19.5%] h-[3.2%] w-[2.9%] rounded-full bg-orange-400/80 blur-[6px]" />
            </div>
            {/* Blink lids */}
            <span ref={lidLRef} className="tp-lid absolute left-[44.9%] top-[19.8%] h-[2.1%] w-[2.5%] rounded-[50%] bg-[#05080f]" />
            <span ref={lidRRef} className="tp-lid absolute left-[53%] top-[19.8%] h-[2.1%] w-[2.5%] rounded-[50%] bg-[#05080f]" />

            {/* Mouth cavity + tongue, revealed as the jaw drops */}
            <div
              ref={cavityRef}
              className="absolute left-[46.9%] top-[32.9%] h-[2.7%] w-[6.6%] origin-top rounded-[50%] opacity-0"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 28%, #431016 0%, #1c050c 52%, #000000 82%)',
                boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.95), 0 0 12px rgba(249,115,22,0.25)',
              }}
            >
              <span
                className="absolute bottom-[6%] left-[24%] h-[46%] w-[52%] rounded-[50%] blur-[1px]"
                style={{ background: 'radial-gradient(ellipse at 50% 40%, #8a3049 0%, #4a1220 70%, transparent 100%)' }}
              />
            </div>
            {/* Warm voice glow around the muzzle while talking */}
            <div
              ref={mouthGlowRef}
              className="absolute left-[45.5%] top-[31.5%] h-[5%] w-[9.4%] rounded-full bg-orange-400/60 opacity-0 blur-xl"
            />

            {/* The jaw itself: duplicate portrait clipped to chin/lower muzzle */}
            <img
              ref={jawRef}
              decoding="async"
              src={pantherRockImg}
              alt=""
              draggable={false}
              className="tp-jaw absolute inset-0 h-full w-full object-cover"
            />

            {/* Sound-wave rings from the mouth */}
            {active && (
              <div className="absolute left-[50.2%] top-[34%]">
                {[0, 1, 2].map((ring) => (
                  <span
                    key={ring}
                    className="tp-ring absolute left-0 top-0 h-32 w-32 rounded-full border-2 border-orange-300/60 shadow-[0_0_30px_rgba(249,115,22,0.4)]"
                    style={{ animationDelay: `${ring * 0.58}s` }}
                  />
                ))}
              </div>
            )}
            {burstKey > 0 && flare && (
              <div key={burstKey} className="absolute left-[50.2%] top-[34%]">
                {[0, 1].map((ring) => (
                  <span
                    key={ring}
                    className="tp-ring-burst absolute left-0 top-0 h-40 w-40 rounded-full border-[3px] border-orange-200/90 shadow-[0_0_38px_rgba(249,115,22,0.6)]"
                    style={{ animationDelay: `${ring * 0.16}s` }}
                  />
                ))}
              </div>
            )}
            </div>
          </div>
        </div>

        {/* Landing ring + dust after a jump */}
        {landingKey > 0 && (
          <div key={landingKey} className="pointer-events-none absolute inset-0">
            <span className="tp-land-ring absolute left-1/2 top-[93%] h-24 w-72 rounded-[50%] border-[3px] border-orange-200/80 shadow-[0_0_34px_rgba(249,115,22,0.5)]" />
            {DUST.map((dust, i) => (
              <span
                key={i}
                className="tp-dust absolute left-1/2 top-[93%] rounded-full bg-amber-100/70 blur-[3px]"
                style={
                  {
                    width: dust.size,
                    height: dust.size,
                    animationDelay: dust.delay,
                    '--dx': dust.dx,
                    '--dy': dust.dy,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}
      </div>

      {/* Bottom fade for title legibility (plain gradient, no artwork) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#020617]/95 via-[#020617]/45 to-transparent" />

      {/* Touch / drag surface: the whole panther */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Black Panther. Drag to rotate 360 degrees. Tap to hear his roar and greeting. Double-tap to make him jump. Arrow keys rotate."
        title="Drag to rotate • Tap: roar • Double-tap: jump"
        className="absolute inset-0 z-10 cursor-grab touch-pan-y select-none focus:outline-none focus-visible:ring-4 focus-visible:ring-orange-300/80 active:cursor-grabbing"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onKeyDown={handleKeyDown}
        onContextMenu={(event) => event.preventDefault()}
      />
      <span
        aria-hidden="true"
        className="tp-hint pointer-events-none absolute left-3 top-3 z-20 inline-flex max-w-[62%] items-center gap-1.5 rounded-full bg-black/55 px-3.5 py-2.5 text-[11px] font-bold leading-tight text-orange-100 ring-1 ring-orange-300/50 backdrop-blur-md sm:left-4 sm:top-4 sm:text-xs"
      >
        <PawPrint className="h-4 w-4 shrink-0" aria-hidden="true" />
        Drag to rotate • Tap: roar • Double-tap: jump
      </span>

      {/* Sound controls (above the touch surface) */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-2 sm:right-4 sm:top-4">
        {canReplay && !speaking && (
          <button
            type="button"
            onClick={onReplay}
            aria-label="Replay Black Panther's last answer aloud"
            title="Replay answer"
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-black/55 px-3.5 text-xs font-bold text-orange-100 ring-1 ring-orange-300/50 backdrop-blur-md transition-all hover:bg-black/75"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Replay
          </button>
        )}
        {speaking && (
          <button
            type="button"
            onClick={onStopSpeaking}
            aria-label="Stop Black Panther speaking"
            title="Stop speaking"
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-red-600/85 px-3.5 text-xs font-bold text-white ring-1 ring-red-300/60 backdrop-blur-md transition-all hover:bg-red-600"
          >
            <Square className="h-4 w-4" aria-hidden="true" />
            Stop
          </button>
        )}
        <button
          type="button"
          onClick={onToggleSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Mute Black Panther voice' : 'Unmute Black Panther voice'}
          title={soundOn ? 'Voice on — tap to mute' : 'Voice muted — tap to unmute'}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-black/55 px-3.5 text-xs font-bold text-orange-100 ring-1 ring-orange-300/50 backdrop-blur-md transition-all hover:bg-black/75"
        >
          {soundOn ? (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          )}
          {soundOn ? 'Voice On' : 'Muted'}
        </button>
      </div>

      {/* Title + live status (left) and equalizer + 360° button (right) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-end justify-between gap-3 p-4 sm:p-6">
        <div className="min-w-0">
          <p className="type-eyebrow text-orange-300">Black Panther · AI Tutor</p>
          <h1 className="type-h1 font-display font-bold leading-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.8)]">
            Black Panther — ask, understand, master
          </h1>
          <p aria-live="polite" className="type-body mt-1 font-semibold text-blue-100/95">
            {statusText}
          </p>
        </div>
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {active && (
            <div ref={eqRef} aria-hidden="true" className="flex h-12 origin-bottom items-end gap-1 pb-1">
              {[0.9, 0.5, 1, 0.65, 0.85, 0.45, 0.75].map((scale, i) => (
                <span
                  key={i}
                  className="tp-eq-bar w-2 rounded-full bg-gradient-to-t from-orange-600 to-amber-200 shadow-[0_0_10px_rgba(249,115,22,0.8)]"
                  style={{ height: `${Math.round(scale * 44)}px`, animationDelay: `${i * 0.09}s` }}
                />
              ))}
            </div>
          )}
          {listening && !active && (
            <span className="inline-flex items-center gap-2 rounded-full bg-red-600/85 px-3.5 py-2 text-xs font-bold text-white">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-white" aria-hidden="true" />
              Listening…
            </span>
          )}
          <button
            type="button"
            onClick={() => startSpin(1)}
            aria-label="Rotate Black Panther 360 degrees"
            title="Spin 360°"
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-black/55 px-3.5 text-xs font-bold text-orange-100 ring-1 ring-orange-300/50 backdrop-blur-md transition-all hover:bg-black/75"
          >
            <Rotate3d className="h-4 w-4" aria-hidden="true" />
            360°
          </button>
        </div>
      </div>
    </header>
  );
};
