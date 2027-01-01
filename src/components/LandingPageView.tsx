import { friendlyAuthError } from '../utils/authErrors';
import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  Download,
  FileText,
  GraduationCap,
  Link2,
  Menu,
  Network,
  Play,
  Rocket,
  Sparkles,
  Trophy,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppView } from '../types';
import { LandingArtBackground } from './LandingArtBackground';
import { LandingHeroBook, type LandingLang } from './LandingHeroBook';
import { Logo } from './Logo';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { InstallGuideModal } from './PWAInstallBanner';
import '../landing.css';

import pdfFeatureImg from '../assets/images/hero_3d_glass_study_1798620426013.jpg';
import youtubeFeatureImg from '../assets/images/icon_3d_youtube_learning_1798623656608.jpg';
import tutorFeatureImg from '../assets/images/icon_3d_ai_tutor_1798623657776.jpg';
import quizFeatureImg from '../assets/images/icon_3d_quiz_flashcards_1798623657719.jpg';

/* LandingPageView v8 — SHORT landing; hero centerpiece is the
   reference-animation book scene (LandingHeroBook) with a working
   EN/தமிழ் pill toggle. Sections:
   hero -> stats strip -> 4 key features -> brief YouTube workflow ->
   CTA -> footer. (Showcase tabs, long feature/architecture/student-
   teacher/how-it-works sections removed per Vel's feedback.)
   Interface unchanged: no props, everything flows through useApp(). */

type InfoDialogKey = 'about' | 'contact' | 'privacy' | 'terms' | null;

const NAV_LINKS = [
  { label: 'Features', id: 'features' },
  { label: 'YouTube Learning', id: 'youtube-learning' },
];

const STATS = [
  { value: '18+', label: 'Study sections' },
  { value: '1·2·5·16', label: 'Mark-wise Q&A' },
  { value: 'EN + தமிழ்', label: 'Languages' },
  { value: 'PDF', label: 'Notes & diagrams' },
];

/* Hero copy switched by the EN / தமிழ் pill under the 3D book. */
const HERO_COPY: Record<
  LandingLang,
  { eyebrow: string; h1a: string; h1b: string; lede: string; start: string; dashboard: string; google: string; guest: string; install: string }
> = {
  en: {
    eyebrow: 'Intelligent Learning & Assessment Platform',
    h1a: 'Learn Anything.',
    h1b: 'Understand Everything.',
    lede: 'Turn PDFs, lecture videos and tough subjects into clear notes, mark-wise answers, quizzes and flashcards — with Black Panther AI beside you.',
    start: 'Start Learning Free',
    dashboard: 'Go to Dashboard',
    google: 'Sign in with Google',
    guest: 'Continue as Guest',
    install: 'Install App',
  },
  ta: {
    eyebrow: 'அறிவார்ந்த கற்றல் & மதிப்பீட்டு தளம்',
    h1a: 'எதையும் கற்கலாம்.',
    h1b: 'எல்லாவற்றையும் புரிந்துகொள்ளலாம்.',
    lede: 'PDF-கள், விரிவுரை வீடியோக்கள் மற்றும் கடினமான பாடங்களைத் தெளிவான குறிப்புகள், மதிப்பெண் வாரியான விடைகள், வினாடி வினாக்கள் மற்றும் ஃபிளாஷ்கார்டுகளாக மாற்றுங்கள் — Black Panther AI உங்களுடன்.',
    start: 'இலவசமாகத் தொடங்குங்கள்',
    dashboard: 'டாஷ்போர்டுக்குச் செல்லவும்',
    google: 'Google மூலம் உள்நுழைக',
    guest: 'விருந்தினராகத் தொடரவும்',
    install: 'ஆப் நிறுவவும்',
  },
};

const FEATURES: Array<{
  icon: LucideIcon;
  title: string;
  text: string;
  view: AppView;
  image: string;
  hue: number;
  c1: string;
  c2: string;
}> = [
  {
    icon: FileText,
    title: 'Smart PDF Learning',
    text: 'Upload PDFs or scans — get cited summaries, notes and page-wise Q&A.',
    view: 'documents',
    image: pdfFeatureImg,
    hue: 68,
    c1: '#a78bfa',
    c2: '#7c3aed',
  },
  {
    icon: Play,
    title: 'YouTube Learning',
    text: 'Paste a lecture link — transcript, mark-wise Q&A, mind maps and quiz.',
    view: 'youtube',
    image: youtubeFeatureImg,
    hue: 148,
    c1: '#fb7185',
    c2: '#e11d48',
  },
  {
    icon: Brain,
    title: 'Black Panther AI Tutor',
    text: 'Step-by-step answers in English, Simple English or Tamil, any time.',
    view: 'tutor',
    image: tutorFeatureImg,
    hue: -12,
    c1: '#2dd4bf',
    c2: '#0d9488',
  },
  {
    icon: Zap,
    title: 'Quizzes & Flashcards',
    text: 'Practice MCQs and revise with spaced-repetition flashcards and XP.',
    view: 'quizzes',
    image: quizFeatureImg,
    hue: -158,
    c1: '#fbbf24',
    c2: '#d97706',
  },
];

const YOUTUBE_STEPS: Array<{ icon: LucideIcon; title: string; text: string; c1: string; c2: string }> = [
  { icon: Link2, title: 'Paste URL', text: 'Any watch, Shorts or live link', c1: '#fb7185', c2: '#e11d48' },
  { icon: FileText, title: 'Transcript', text: 'Verbatim, with timestamps', c1: '#f472b6', c2: '#db2777' },
  { icon: Sparkles, title: 'Q&A + Notes', text: '1, 2, 5, 16-mark answers', c1: '#a78bfa', c2: '#7c3aed' },
  { icon: Network, title: 'Mind Map', text: 'Visual branches + flowchart', c1: '#38bdf8', c2: '#2563eb' },
  { icon: Trophy, title: 'Quiz', text: 'Practice from the lecture', c1: '#fbbf24', c2: '#d97706' },
];

/* Full-screen blinking sparkles across the hero (deterministic layout,
   twinkle/shine via index.css; static under prefers-reduced-motion). */
const HERO_SPARKLES: Array<{ left: string; top: string; size: number; delay: number; color: string; glyph: string; desktopOnly?: boolean }> = [
  { left: '4%', top: '10%', size: 22, delay: 0, color: '#f59e0b', glyph: '✨' },
  { left: '12%', top: '26%', size: 16, delay: -0.8, color: '#ec4899', glyph: '✦' },
  { left: '20%', top: '8%', size: 14, delay: -1.6, color: '#2563eb', glyph: '✦' },
  { left: '30%', top: '18%', size: 20, delay: -0.4, color: '#7c3aed', glyph: '✨', desktopOnly: true },
  { left: '42%', top: '6%', size: 15, delay: -2.1, color: '#f59e0b', glyph: '✦' },
  { left: '54%', top: '14%', size: 18, delay: -1.2, color: '#ec4899', glyph: '✦', desktopOnly: true },
  { left: '66%', top: '7%', size: 22, delay: -0.2, color: '#f59e0b', glyph: '✨' },
  { left: '78%', top: '20%', size: 15, delay: -1.9, color: '#0d9488', glyph: '✦' },
  { left: '90%', top: '10%', size: 19, delay: -0.7, color: '#7c3aed', glyph: '✦' },
  { left: '96%', top: '32%', size: 16, delay: -2.4, color: '#f59e0b', glyph: '✨' },
  { left: '6%', top: '48%', size: 15, delay: -1.4, color: '#2563eb', glyph: '✦' },
  { left: '16%', top: '66%', size: 20, delay: -0.5, color: '#f59e0b', glyph: '✨', desktopOnly: true },
  { left: '28%', top: '84%', size: 14, delay: -2.8, color: '#ec4899', glyph: '✦' },
  { left: '44%', top: '92%', size: 18, delay: -1.0, color: '#7c3aed', glyph: '✦', desktopOnly: true },
  { left: '60%', top: '86%', size: 15, delay: -0.9, color: '#f59e0b', glyph: '✦' },
  { left: '74%', top: '94%', size: 20, delay: -1.7, color: '#ec4899', glyph: '✨', desktopOnly: true },
  { left: '86%', top: '72%', size: 14, delay: -0.3, color: '#2563eb', glyph: '✦' },
  { left: '94%', top: '56%', size: 17, delay: -2.2, color: '#f59e0b', glyph: '✦' },
  { left: '38%', top: '38%', size: 12, delay: -1.3, color: '#f59e0b', glyph: '✦', desktopOnly: true },
  { left: '70%', top: '44%', size: 12, delay: -2.6, color: '#ffffff', glyph: '✦', desktopOnly: true },
];

const HeroSparkles: React.FC = () => (
  <div aria-hidden="true" className="lp-sparkle-layer">
    <div className="lp-hero-shine" />
    {HERO_SPARKLES.map((s, i) => (
      <span
        key={i}
        className={`lp-sparkle${s.desktopOnly ? ' lp-sparkle-desktop' : ''}`}
        style={{ left: s.left, top: s.top, fontSize: s.size, animationDelay: `${s.delay}s`, color: s.color }}
      >
        {s.glyph}
      </span>
    ))}
  </div>
);

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
    <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.1 3.7-8.8z" />
    <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5l-3.9 3C3.3 21.3 7.3 24 12 24z" />
    <path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4l-3.9-3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l3.9-3z" />
    <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l3.9 3c.9-2.8 3.6-4.9 6.8-4.9z" />
  </svg>
);

const Tile: React.FC<{ icon: LucideIcon; c1: string; c2: string; size?: number; iconSize?: number }> = ({
  icon: Icon,
  c1,
  c2,
  size = 44,
  iconSize = 21,
}) => (
  <span
    aria-hidden="true"
    className="lp-tile3d"
    style={{ '--c1': c1, '--c2': c2, width: size, height: size, borderRadius: '0.9rem' } as React.CSSProperties}
  >
    <Icon style={{ width: iconSize, height: iconSize }} />
  </span>
);

export const LandingPageView: React.FC = () => {
  const { authReady, user, setView, openAuthModal, signInGoogle } = useApp();
  const hasSession = authReady && Boolean(user);
  const { isInstalled: appInstalled, install: installApp } = usePWAInstall();
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [infoDialog, setInfoDialog] = useState<InfoDialogKey>(null);
  const [heroLang, setHeroLang] = useState<LandingLang>(() => {
    try {
      return window.localStorage.getItem('landing-hero-lang') === 'ta' ? 'ta' : 'en';
    } catch {
      return 'en';
    }
  });
  const heroCopy = HERO_COPY[heroLang];
  const handleHeroLang = (lang: LandingLang) => {
    setHeroLang(lang);
    try {
      window.localStorage.setItem('landing-hero-lang', lang);
    } catch {
      /* private mode: toggle still works for this visit */
    }
  };

  const handleInstallApp = async () => {
    const outcome = await installApp();
    if (outcome === 'unavailable' || outcome === 'dismissed') setShowInstallGuide(true);
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!infoDialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoDialog(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [infoDialog]);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
  };

  const handleSignIn = () => {
    setMobileMenuOpen(false);
    if (hasSession) {
      setView('dashboard');
      return;
    }
    openAuthModal(
      'Sign in to sync documents, lecture transcripts, notes, and assessments across devices.',
      undefined,
      'login',
    );
  };

  const handleGetStarted = () => {
    setMobileMenuOpen(false);
    if (hasSession) {
      setView('dashboard');
      return;
    }
    openAuthModal(
      'Create your free AI StudyMate account to save PDFs, YouTube transcripts, flashcards, and progress.',
      undefined,
      'signup',
    );
  };

  const handleGoogleSignIn = () => {
    setMobileMenuOpen(false);
    if (hasSession) {
      setView('dashboard');
      return;
    }
    try {
      const result = signInGoogle() as unknown as Promise<unknown> | undefined;
      result?.catch((err: unknown) =>
        openAuthModal(
          friendlyAuthError(err, 'google', window.location.hostname),
          undefined,
          'login',
        ),
      );
    } catch {
      openAuthModal('Sign in to sync your study workspace across devices.', undefined, 'login');
    }
  };

  const handleGuest = () => {
    setMobileMenuOpen(false);
    setView('dashboard');
  };

  return (
    <div className="lp-root">
      <LandingArtBackground />
      <HeroSparkles />
      <InstallGuideModal open={showInstallGuide} onClose={() => setShowInstallGuide(false)} />
      <div className="relative z-10">
        {/* nav */}
        <header className="lp-nav">
          <div className={`lp-nav-bar ${scrolled ? 'is-scrolled' : ''}`}>
            <div className="flex h-14 items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-5">
              <button
                type="button"
                aria-label="AI StudyMate — back to top"
                onClick={() => window.scrollTo({ top: 0, behavior: 'auto' })}
                className="lp-logo-btn lp-focus flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl cursor-pointer"
              >
                <span className="lp-logo-mark inline-flex">
                  <Logo size={38} className="shrink-0 drop-shadow-[0_10px_18px_rgba(124,58,237,0.45)]" />
                </span>
                <span className="lp-display hidden text-base font-bold tracking-tight text-[#1b1440] min-[400px]:inline sm:text-lg">
                  AI <span className="lp-grad-text">StudyMate</span>
                </span>
              </button>

              <nav aria-label="Primary landing navigation" className="hidden items-center gap-4 lg:flex xl:gap-6">
                {NAV_LINKS.map((link) => (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => scrollToSection(link.id)}
                    className="lp-nav-link lp-focus cursor-pointer"
                  >
                    {link.label}
                  </button>
                ))}
              </nav>

              <div className="flex shrink-0 items-center gap-2">
                {!appInstalled && (
                  <button
                    type="button"
                    onClick={handleInstallApp}
                    className="lp-nav-link lp-focus hidden cursor-pointer px-2 min-[480px]:inline-flex"
                  >
                    <Download className="mr-1 h-4 w-4" aria-hidden="true" />
                    Install App
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="lp-nav-link lp-focus hidden cursor-pointer px-3 sm:inline-flex"
                >
                  {hasSession ? 'Dashboard' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={handleGetStarted}
                  className="lp-btn lp-btn-primary lp-btn-nav lp-focus cursor-pointer"
                >
                  {hasSession ? 'Open App' : 'Get Started'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                  aria-expanded={mobileMenuOpen}
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  className="lp-focus inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-violet-200 bg-white/80 text-[#4c1d95] cursor-pointer lg:hidden"
                >
                  {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {mobileMenuOpen && (
              <div className="border-t border-violet-100 px-4 py-3 lg:hidden">
                {NAV_LINKS.map((link) => (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => scrollToSection(link.id)}
                    className="lp-focus block min-h-[44px] w-full rounded-xl px-3 py-2 text-left text-[0.95rem] font-bold text-[#453d75] cursor-pointer"
                  >
                    {link.label}
                  </button>
                ))}
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleSignIn}
                    className="lp-btn lp-btn-glass lp-btn-sm lp-focus flex-1 cursor-pointer"
                  >
                    {hasSession ? 'Dashboard' : 'Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={handleGetStarted}
                    className="lp-btn lp-btn-primary lp-btn-sm lp-focus flex-1 cursor-pointer"
                  >
                    {hasSession ? 'Open App' : 'Get Started'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* hero */}
        <section className="lp-hero">
          <div className="lp-wrap lp-hero-grid">
            <div className="min-w-0">
              <div aria-hidden="true" className="lp-hero-logo-row">
                <span className="lp-hero-logo-halo" />
                <Logo size={68} flip className="drop-shadow-[0_18px_28px_rgba(124,58,237,0.5)]" />
                <span className="lp-hero-chip lp-hero-chip-a"><BookOpen className="h-4 w-4" /></span>
                <span className="lp-hero-chip lp-hero-chip-b"><GraduationCap className="h-4 w-4" /></span>
                <span className="lp-hero-chip lp-hero-chip-c"><Rocket className="h-4 w-4" /></span>
                <span className="lp-hero-chip lp-hero-chip-d"><Sparkles className="h-4 w-4" /></span>
              </div>
              <p className={`lp-eyebrow${heroLang === 'ta' ? ' landing-eyebrow-ta' : ''}`} lang={heroLang}>
                <Sparkles className="h-4 w-4 text-fuchsia-600" aria-hidden="true" />
                {heroCopy.eyebrow}
              </p>
              <h1 className={`lp-display lp-h1 mt-4 sm:mt-5${heroLang === 'ta' ? ' landing-h1-ta' : ''}`} lang={heroLang}>
                {heroCopy.h1a}
                <br />
                <span className="lp-grad-text">{heroCopy.h1b}</span>
              </h1>
              <p className="lp-lede mt-4 max-w-xl text-[0.95rem] sm:mt-5 sm:text-lg" lang={heroLang}>
                {heroCopy.lede}
              </p>

              <div className="lp-hero-ctas mt-6 sm:mt-8" lang={heroLang}>
                <button type="button" onClick={handleGetStarted} className="lp-btn lp-btn-primary lp-focus cursor-pointer">
                  {hasSession ? heroCopy.dashboard : heroCopy.start}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={handleGoogleSignIn} className="lp-btn lp-btn-white lp-focus cursor-pointer">
                  <GoogleMark />
                  {heroCopy.google}
                </button>
                <button type="button" onClick={handleGuest} className="lp-btn lp-btn-glass lp-focus cursor-pointer">
                  {heroCopy.guest}
                </button>
                {!appInstalled && (
                  <button type="button" onClick={handleInstallApp} className="lp-btn lp-btn-glass lp-focus cursor-pointer">
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {heroCopy.install}
                  </button>
                )}
              </div>
            </div>

            {/* v8 reference scene: cozy desk/library, 3D open book,
                orbiting symbol coins, cap/bulb/globe, EN-தமிழ் pill */}
            <div className="lp-stage min-w-0">
              <LandingHeroBook lang={heroLang} onLangChange={handleHeroLang} />
            </div>
          </div>
        </section>

        {/* stats strip */}
        <section aria-label="AI StudyMate at a glance" className="lp-section lp-reveal py-0!">
          <div className="lp-wrap">
            <dl className="lp-card grid grid-cols-2 gap-x-3 gap-y-4 px-4 py-4 sm:grid-cols-4 sm:px-6 sm:py-5">
              {STATS.map((stat) => (
                <div key={stat.label} className="min-w-0 text-center sm:text-left">
                  <dt className="sr-only">{stat.label}</dt>
                  <dd className="lp-display truncate text-lg font-extrabold leading-none text-[#1b1440] sm:text-2xl">
                    <span className="lp-grad-text">{stat.value}</span>
                  </dd>
                  <dd className="mt-1.5 text-[0.68rem] font-bold uppercase tracking-wide text-[#5d568a] sm:text-[0.72rem]">
                    {stat.label}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* key features */}
        <section id="features" className="lp-section lp-reveal scroll-mt-24">
          <div className="lp-wrap">
            <div className="max-w-2xl">
              <p className="lp-kicker text-violet-700">Key Features</p>
              <h2 className="lp-display lp-h2 mt-2">
                Everything you need to <span className="lp-grad-text">study smarter.</span>
              </h2>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-3.5 min-[480px]:grid-cols-2 sm:mt-8 sm:gap-5 lg:grid-cols-4">
              {FEATURES.map((feature) => (
                <button
                  key={feature.title}
                  type="button"
                  onClick={() => setView(feature.view)}
                  className="lp-card lp-tile-btn lp-focus group overflow-hidden cursor-pointer"
                >
                  <span className="relative block h-24 overflow-hidden sm:h-28" aria-hidden="true">
                    <img decoding="async"
                      src={feature.image}
                      alt=""
                      draggable={false}
                      className="h-full w-full object-cover"
                      style={{ filter: `hue-rotate(${feature.hue}deg) saturate(1.65) contrast(1.05)` }}
                    />
                    <span
                      className="absolute inset-0"
                      style={{
                        background: `linear-gradient(180deg, transparent 30%, ${feature.c2}55), linear-gradient(120deg, ${feature.c1}33, transparent 60%)`,
                      }}
                    />
                    <span className="absolute bottom-2.5 left-3">
                      <Tile icon={feature.icon} c1={feature.c1} c2={feature.c2} size={40} iconSize={19} />
                    </span>
                  </span>
                  <span className="block p-4">
                    <span className="lp-display block text-[0.98rem] font-bold leading-snug text-[#1b1440]">
                      {feature.title}
                    </span>
                    <span className="mt-1.5 block text-[0.84rem] font-semibold leading-relaxed text-[#5d568a]">
                      {feature.text}
                    </span>
                    <span className="mt-2.5 flex items-center gap-1 text-xs font-extrabold" style={{ color: feature.c2 }}>
                      Open
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* brief YouTube workflow */}
        <section id="youtube-learning" className="lp-section lp-band lp-reveal scroll-mt-24 py-10! sm:py-14!">
          <div className="lp-wrap">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="max-w-xl">
                <p className="lp-kicker text-rose-600">YouTube Learning</p>
                <h2 className="lp-display lp-h2 mt-2">
                  One lecture link. <span className="lp-grad-text">Full study kit.</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setView('youtube')}
                className="lp-btn lp-btn-primary lp-btn-sm lp-focus cursor-pointer"
              >
                Try YouTube Learning
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:gap-4 lg:grid-cols-5">
              {YOUTUBE_STEPS.map((step, i) => (
                <li
                  key={step.title}
                  className={`lp-card relative p-3.5 sm:p-4 ${i === YOUTUBE_STEPS.length - 1 ? 'col-span-2 lg:col-span-1' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className="lp-display absolute right-3 top-2.5 text-sm font-extrabold"
                    style={{ color: step.c2 }}
                  >
                    {i + 1}
                  </span>
                  <Tile icon={step.icon} c1={step.c1} c2={step.c2} size={40} iconSize={19} />
                  <p className="lp-display mt-3 text-[0.92rem] font-bold leading-snug text-[#1b1440]">{step.title}</p>
                  <p className="mt-1 text-[0.8rem] font-semibold leading-relaxed text-[#5d568a]">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* final CTA */}
        <section className="lp-section lp-reveal">
          <div className="lp-wrap">
            <div className="lp-cta px-5 py-10 text-center sm:px-12 sm:py-14">
              <div className="relative">
                <span className="flex justify-center"><Logo size={56} flip className="drop-shadow-[0_18px_32px_rgba(0,0,0,0.4)]" /></span>
                <h2 className="lp-display mx-auto mt-4 max-w-2xl text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
                  Make Every Study Session Count.
                </h2>
                <p className="mx-auto mt-3 max-w-xl text-[0.95rem] font-semibold text-violet-100 sm:text-lg">
                  Start learning smarter with AI StudyMate — free with Google or as a guest.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3 sm:mt-8">
                  <button type="button" onClick={handleGetStarted} className="lp-btn lp-btn-white lp-focus cursor-pointer">
                    {hasSession ? 'Go to Dashboard' : 'Get Started Free'}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={handleGoogleSignIn} className="lp-btn lp-btn-white lp-focus cursor-pointer">
                    <GoogleMark />
                    Sign in with Google
                  </button>
                  <button
                    type="button"
                    onClick={handleGuest}
                    className="lp-btn lp-focus cursor-pointer border border-white/50 bg-white/15 text-white backdrop-blur-md"
                  >
                    Continue as Guest
                  </button>
                  {!appInstalled && (
                    <button
                      type="button"
                      onClick={handleInstallApp}
                      className="lp-btn lp-focus cursor-pointer border border-white/50 bg-white/15 text-white backdrop-blur-md"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Install App
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* footer */}
        <footer className="lp-section border-t border-white/80 bg-white/70 backdrop-blur-md py-0!">
          <div className="lp-wrap grid grid-cols-2 gap-x-4 gap-y-6 py-8 sm:py-10 lg:grid-cols-4">
            <div className="col-span-2 space-y-2.5 lg:col-span-1">
              <div className="flex items-center gap-2.5">
                <Logo size={34} className="shrink-0" />
                <span className="lp-display text-base font-bold text-[#1b1440]">
                  AI <span className="lp-grad-text">StudyMate</span>
                </span>
              </div>
              <p className="max-w-xs text-[0.84rem] leading-relaxed text-[#5d568a]">
                AI-powered learning and assessment for students and teachers. Free with
                Google, email or guest access.
              </p>
            </div>

            <nav aria-label="Product" className="space-y-1">
              <p className="lp-display pb-1 text-sm font-bold text-[#1b1440]">Product</p>
              <ul className="space-y-0.5">
                <li><button type="button" onClick={() => scrollToSection('features')} className="lp-footer-link lp-focus cursor-pointer">Key Features</button></li>
                <li><button type="button" onClick={() => scrollToSection('youtube-learning')} className="lp-footer-link lp-focus cursor-pointer">YouTube Learning</button></li>
                <li><button type="button" onClick={() => setView('tutor')} className="lp-footer-link lp-focus cursor-pointer">Black Panther AI</button></li>
              </ul>
            </nav>

            <nav aria-label="App sections" className="space-y-1">
              <p className="lp-display pb-1 text-sm font-bold text-[#1b1440]">App</p>
              <ul className="space-y-0.5">
                <li><button type="button" onClick={() => setView('dashboard')} className="lp-footer-link lp-focus cursor-pointer">Dashboard</button></li>
                <li><button type="button" onClick={() => setView('documents')} className="lp-footer-link lp-focus cursor-pointer">My Documents</button></li>
                <li><button type="button" onClick={() => setView('teacher')} className="lp-footer-link lp-focus cursor-pointer">Teacher Portal</button></li>
              </ul>
            </nav>

            <nav aria-label="Information" className="space-y-1">
              <p className="lp-display pb-1 text-sm font-bold text-[#1b1440]">Information</p>
              <ul className="space-y-0.5">
                <li><button type="button" onClick={() => setInfoDialog('about')} className="lp-footer-link lp-focus cursor-pointer">About</button></li>
                <li><button type="button" onClick={() => setInfoDialog('contact')} className="lp-footer-link lp-focus cursor-pointer">Contact</button></li>
                <li><button type="button" onClick={() => setInfoDialog('privacy')} className="lp-footer-link lp-focus cursor-pointer">Privacy Policy</button></li>
                <li><button type="button" onClick={() => setInfoDialog('terms')} className="lp-footer-link lp-focus cursor-pointer">Terms of Service</button></li>
              </ul>
            </nav>
          </div>

          <div className="lp-wrap flex flex-col items-center justify-between gap-1.5 border-t border-violet-100 py-5 text-xs font-semibold text-[#5d568a] sm:flex-row">
            <p>© {new Date().getFullYear()} AI StudyMate. All rights reserved.</p>
            <p>Student Learning &amp; Teacher Assessment Platform</p>
          </div>
        </footer>

        {/* info dialog */}
        {infoDialog && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="landing-info-title"
            className="lp-dialog-backdrop"
            onClick={() => setInfoDialog(null)}
          >
            <div className="lp-dialog" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between gap-4">
                <h2 id="landing-info-title" className="lp-display text-lg font-bold text-[#1b1440]">
                  {infoDialog === 'about'
                    ? 'About AI StudyMate'
                    : infoDialog === 'contact'
                      ? 'Contact AI StudyMate'
                      : infoDialog === 'privacy'
                        ? 'Privacy Policy'
                        : 'Terms of Service'}
                </h2>
                <button
                  type="button"
                  aria-label="Close dialog"
                  onClick={() => setInfoDialog(null)}
                  className="lp-focus inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#4c1d95] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#453d75]">
                {infoDialog === 'about' && (
                  <p>
                    AI StudyMate helps students turn PDFs, YouTube lectures, and notes into cited summaries, separate exam questions and answers, flashcards, mind maps, and adaptive quizzes while giving teachers class, answer-key, and evaluation workflows.
                  </p>
                )}
                {infoDialog === 'contact' && (
                  <p>
                    For educator onboarding, feedback, or platform inquiries, reach the workspace maintainer via your registered Google account profile or open Profile &amp; Settings inside the application.
                  </p>
                )}
                {infoDialog === 'privacy' && (
                  <p>
                    Signed-in study documents, transcripts, quizzes, and evaluations are scoped to your authenticated Firebase user account and authorized class memberships. Guest activity remains locally stored in your browser.
                  </p>
                )}
                {infoDialog === 'terms' && (
                  <p>
                    AI StudyMate is provided for educational study and classroom assessment support. Generated summaries, practice questions, and AI-assisted grading suggestions should always be reviewed alongside primary academic sources.
                  </p>
                )}
              </div>
              <div className="flex justify-end pt-5">
                <button
                  type="button"
                  onClick={() => setInfoDialog(null)}
                  className="lp-btn lp-btn-primary lp-btn-sm lp-focus cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
