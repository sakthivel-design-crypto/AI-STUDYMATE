import React from 'react';
import { SectionScene } from './SectionScene';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  CheckCircle2,
  Cog,
  Compass,
  Cpu,
  FileText,
  Globe2,
  GraduationCap,
  Languages,
  Layers,
  NotebookPen,
  Play,
  Sigma,
  Sparkles,
  Target,
  Upload,
  Video,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SUBJECT_CATEGORIES, getSubjectById } from '../data/subjects';
import type { AppView, LearningEnrollment } from '../types';
import heroImg from '../assets/images/hero_study_workspace_1798216541823.jpg';
import scienceImg from '../assets/images/subject_3d_science_1798620438670.jpg';
import mathImg from '../assets/images/subject_math_geometry_1798216542211.jpg';
import csImg from '../assets/images/subject_cs_ai_1798216543809.jpg';

/* ------------------------------------------------------------------ */
/* Local helpers                                                       */
/* ------------------------------------------------------------------ */

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diffMs = Date.now() - then;
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDuration(totalSec: number | undefined): string | null {
  if (!totalSec || totalSec <= 0) return null;
  const minutes = Math.floor(totalSec / 60);
  const seconds = Math.round(totalSec % 60);
  if (minutes === 0) return `${seconds}s`;
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

/** Imported 3D artwork for the categories that have a matching image. */
const CATEGORY_IMAGES: Record<string, string> = {
  science: scienceImg,
  cs_tech: csImg,
  mathematics: mathImg,
};

/** Gradient + icon fallback for categories without 3D artwork. */
const CATEGORY_FALLBACKS: Record<string, { icon: LucideIcon; gradient: string }> = {
  science: { icon: Sparkles, gradient: 'from-emerald-500 to-teal-700' },
  cs_tech: { icon: Cpu, gradient: 'from-violet-600 to-indigo-800' },
  mathematics: { icon: Sigma, gradient: 'from-amber-500 to-orange-700' },
  languages: { icon: Languages, gradient: 'from-rose-500 via-pink-600 to-fuchsia-700' },
  engineering: { icon: Cog, gradient: 'from-orange-600 via-amber-600 to-yellow-600' },
  general: { icon: Globe2, gradient: 'from-teal-600 via-cyan-700 to-blue-800' },
};

const LEVEL_LABELS: Record<LearningEnrollment['level'], string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  expert: 'Expert',
};

/* ------------------------------------------------------------------ */
/* MyLearningView                                                      */
/* ------------------------------------------------------------------ */

export const MyLearningView: React.FC = () => {
  const {
    profile,
    user,
    enrollments,
    documents,
    youtubeItems,
    notes,
    flashcardSets,
    stats,
    setView,
    setActiveDocId,
    launchQuizPreset,
  } = useApp();

  const displayName = profile?.displayName?.trim() || user?.displayName?.trim() || '';

  const sortedEnrollments = [...enrollments].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  const bookmarkedEnrollments = sortedEnrollments.filter((enrollment) => enrollment.bookmarked);
  const bookmarkedNotes = [...notes]
    .filter((note) => note.bookmarked)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const bookmarkedCount = bookmarkedEnrollments.length + bookmarkedNotes.length;
  const completedTopicsTotal = enrollments.reduce(
    (sum, enrollment) => sum + enrollment.completedTopics.length,
    0
  );
  const recentDocuments = [...documents]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 4);
  const recentVideos = [...youtubeItems]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 4);
  const sortedFlashcardSets = [...flashcardSets].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );

  const hasAnything =
    enrollments.length > 0 ||
    documents.length > 0 ||
    youtubeItems.length > 0 ||
    notes.length > 0 ||
    flashcardSets.length > 0;

  const summaryChips: Array<{ label: string; value: number; icon: LucideIcon; view: AppView }> = [
    { label: 'Enrolled subjects', value: enrollments.length, icon: GraduationCap, view: 'subjects' },
    { label: 'Bookmarked', value: bookmarkedCount, icon: Bookmark, view: 'notes' },
    { label: 'Topics completed', value: completedTopicsTotal, icon: CheckCircle2, view: 'subjects' },
    { label: 'Documents', value: documents.length, icon: FileText, view: 'documents' },
    { label: 'Videos', value: youtubeItems.length, icon: Video, view: 'youtube' },
    { label: 'Notes', value: notes.length, icon: NotebookPen, view: 'notes' },
  ];

  const openDocument = (docId: string): void => {
    setActiveDocId(docId);
    setView('documents');
  };

  const renderEnrollmentCard = (enrollment: LearningEnrollment): React.ReactNode => {
    const subject = getSubjectById(enrollment.subjectId);
    const subjectName = subject?.name ?? enrollment.subjectId;
    const topicCount = subject?.topics.length ?? 0;
    const percent =
      topicCount > 0
        ? Math.min(100, Math.round((enrollment.completedTopics.length / topicCount) * 100))
        : 0;
    const nextTopic = subject?.topics.find(
      (topic) => !enrollment.completedTopics.includes(topic)
    );
    return (
      <article
        key={enrollment.id}
        className="landing-glass-card card-3d flex flex-col rounded-3xl border border-white/40 p-5 shadow-md dark:border-white/10"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl icon-tile-3d text-white">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-display truncate type-h3 font-bold text-slate-900 dark:text-white">
              {subjectName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {LEVEL_LABELS[enrollment.level]} · updated {relativeTime(enrollment.updatedAt)}
            </p>
          </div>
          {enrollment.bookmarked && (
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[color:var(--accent-soft)] theme-accent-text dark:bg-[color:var(--accent-soft)]"
              title="Bookmarked"
            >
              <Bookmark className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Bookmarked</span>
            </span>
          )}
        </div>

        {subject ? (
          <>
            <div
              className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10"
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${subjectName} progress: ${percent}%`}
            >
              <div
                className="progress-theme h-full rounded-full transition-all duration-700"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {enrollment.completedTopics.length} of {topicCount} topics completed · {percent}%
            </p>
            {enrollment.lastTopic && (
              <p className="mt-1 truncate text-sm text-slate-500 dark:text-slate-400">
                Last topic: <span className="font-semibold">{enrollment.lastTopic}</span>
              </p>
            )}
            {nextTopic && percent < 100 && (
              <p className="mt-1 truncate text-sm text-slate-500 dark:text-slate-400">
                Up next: <span className="font-semibold">{nextTopic}</span>
              </p>
            )}
            {percent >= 100 && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold theme-accent-text">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                All topics completed — great work!
              </p>
            )}
          </>
        ) : (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            {enrollment.completedTopics.length} topic
            {enrollment.completedTopics.length === 1 ? '' : 's'} completed. This subject is no
            longer in the catalogue, but your progress is saved.
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setView('subjects')}
            aria-label={`Continue learning ${subjectName}`}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl btn-theme px-4 py-2.5 text-sm font-bold text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)]"
          >
            Continue
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          {subject && (
            <button
              type="button"
              onClick={() =>
                launchQuizPreset({
                  subjectId: enrollment.subjectId,
                  topic: enrollment.lastTopic ?? nextTopic,
                  difficulty: enrollment.level,
                })
              }
              aria-label={`Take a ${subjectName} quiz`}
              className="btn-3d inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/70 px-4 py-2.5 text-sm font-bold theme-accent-text transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:bg-[color:var(--accent-soft)] dark:text-white"
            >
              <Target className="h-4 w-4" aria-hidden="true" />
              Quiz me
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="page-enter-3d mx-auto w-full max-w-7xl space-y-10">
      {/* -------------------------------------------------------- Header */}
      <header className="section-banner card-3d rounded-3xl p-5 sm:p-6">
        <SectionScene view="learning" />
        <p className="type-eyebrow text-white/85">
          {displayName ? `${displayName}'s library` : 'Your library'}
        </p>
        <h1 className="type-h1 font-display mt-1 font-extrabold text-white">
          My Learning
        </h1>
        <p className="mt-2 max-w-2xl type-body leading-relaxed text-white/85">
          Everything you are studying in one place — enrolled subjects, documents, videos, notes
          and flashcards, with your real progress on each.
        </p>
      </header>

      {/* ------------------------------------------------- Summary chips */}
      <section aria-label="Learning summary">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {summaryChips.map((chip) => {
            const Icon = chip.icon;
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() => setView(chip.view)}
                aria-label={`${chip.label}: ${chip.value}`}
                className="landing-glass-card card-3d cursor-pointer rounded-3xl border border-white/40 p-4 text-left shadow-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl icon-tile-3d dark:bg-[color:var(--accent-soft)]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-display mt-3 block text-2xl font-extrabold text-slate-900 dark:text-white">
                  {chip.value.toLocaleString()}
                </span>
                <span className="mt-0.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {chip.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {!hasAnything ? (
        /* ------------------------------------------- Full empty state */
        <section
          aria-label="Start learning"
          className="liquid-glass relative overflow-hidden rounded-[2rem] border border-white/40 p-6 shadow-xl dark:border-white/10 sm:p-10"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[color:var(--accent-soft)] blur-3xl dark:bg-[color:var(--accent-soft)]"
          />
          <div className="relative grid items-center gap-10 lg:grid-cols-2">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/60 px-3 py-1 text-xs font-semibold uppercase tracking-wide theme-accent-text dark:bg-[color:var(--accent-soft)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Your library is empty — for now
              </p>
              <h2 className="font-display mt-5 text-3xl font-extrabold leading-tight text-slate-900 dark:text-white sm:text-4xl">
                Start your first <span className="theme-heading">study session</span>
              </h2>
              <p className="mt-4 max-w-xl leading-relaxed text-slate-600 dark:text-slate-300">
                Enroll in a subject, upload a PDF, or learn from a YouTube lecture. Everything you
                study will be collected here with your progress, bookmarks and flashcards.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setView('subjects')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-2xl btn-theme px-5 py-3 text-sm font-bold text-white shadow-lg transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)]"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  Explore Subjects
                </button>
                <button
                  type="button"
                  onClick={() => setView('documents')}
                  className="btn-3d inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/70 px-5 py-3 text-sm font-bold theme-accent-text backdrop-blur transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:bg-[color:var(--accent-soft)] dark:text-white"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Upload a PDF
                </button>
                <button
                  type="button"
                  onClick={() => setView('youtube')}
                  className="btn-3d inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/70 px-5 py-3 text-sm font-bold theme-accent-text backdrop-blur transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:bg-[color:var(--accent-soft)] dark:text-white"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Watch &amp; Learn
                </button>
              </div>
            </div>
            <div className="perspective-1000 mx-auto w-full max-w-md lg:max-w-none">
              <div className="card-3d preserve-3d animate-float overflow-hidden rounded-[1.75rem] border border-white/50 shadow-2xl dark:border-white/10">
                <img decoding="async"
                  src={heroImg}
                  alt="3D glass study scene with floating books and notes"
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* ---------------------------------------- Continue learning */}
          {sortedEnrollments.length > 0 && (
            <section aria-label="Continue learning">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="font-display type-h2 font-extrabold text-slate-900 dark:text-white">
                    Continue learning
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {enrollments.length} enrolled subject{enrollments.length === 1 ? '' : 's'} ·{' '}
                    {completedTopicsTotal} topic{completedTopicsTotal === 1 ? '' : 's'} completed
                    so far.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('subjects')}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold theme-accent-text hover:underline"
                >
                  Browse subjects
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {sortedEnrollments.map(renderEnrollmentCard)}
              </div>
            </section>
          )}

          {/* ---------------------------------------------- Bookmarks */}
          {(bookmarkedEnrollments.length > 0 || bookmarkedNotes.length > 0) && (
            <section
              aria-label="Bookmarked items"
              className="landing-glass-card rounded-[2rem] border border-white/40 p-6 shadow-md dark:border-white/10 sm:p-8"
            >
              <h2 className="font-display flex items-center gap-2 type-h2 font-extrabold text-slate-900 dark:text-white">
                <Bookmark className="h-6 w-6 theme-accent-text" aria-hidden="true" />
                Bookmarked
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {bookmarkedCount} saved item{bookmarkedCount === 1 ? '' : 's'} you marked for
                quick access.
              </p>
              <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                {bookmarkedEnrollments.map((enrollment) => {
                  const subject = getSubjectById(enrollment.subjectId);
                  return (
                    <button
                      key={`bm-enrollment-${enrollment.id}`}
                      type="button"
                      onClick={() => setView('subjects')}
                      aria-label={`Open bookmarked subject ${subject?.name ?? enrollment.subjectId}`}
                      className="group flex cursor-pointer items-center gap-4 rounded-2xl border border-slate-200/70 bg-white/60 px-4 py-3.5 text-left transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10 dark:bg-[#0B1020]/40"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl icon-tile-3d text-white">
                        <BookOpen className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-slate-900 dark:text-white">
                          {subject?.name ?? enrollment.subjectId}
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          Subject · {enrollment.completedTopics.length} topic
                          {enrollment.completedTopics.length === 1 ? '' : 's'} completed
                        </span>
                      </span>
                      <ArrowRight
                        className="h-5 w-5 shrink-0 theme-accent-text transition-transform group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
                {bookmarkedNotes.map((note) => (
                  <button
                    key={`bm-note-${note.id}`}
                    type="button"
                    onClick={() => setView('notes')}
                    aria-label={`Open bookmarked note ${note.title}`}
                    className="group flex cursor-pointer items-center gap-4 rounded-2xl border border-slate-200/70 bg-white/60 px-4 py-3.5 text-left transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10 dark:bg-[#0B1020]/40"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl icon-tile-3d dark:bg-[color:var(--accent-soft)]">
                      <NotebookPen className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-slate-900 dark:text-white">
                        {note.title}
                      </span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        Note{note.folder ? ` · ${note.folder}` : ''} · updated{' '}
                        {relativeTime(note.updatedAt)}
                      </span>
                    </span>
                    <ArrowRight
                      className="h-5 w-5 shrink-0 theme-accent-text transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* ------------------------------- Documents + YouTube columns */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <article
              aria-label="My documents"
              className="landing-glass-card rounded-[1.75rem] border border-white/40 p-6 shadow-md dark:border-white/10"
            >
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                    My documents
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {documents.length} PDF{documents.length === 1 ? '' : 's'} in your library.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('documents')}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold theme-accent-text hover:underline"
                >
                  Open library
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {recentDocuments.length > 0 ? (
                <ul className="mt-5 space-y-3">
                  {recentDocuments.map((doc) => (
                    <li key={doc.id}>
                      <button
                        type="button"
                        onClick={() => openDocument(doc.id)}
                        aria-label={`Open document ${doc.fileName}`}
                        className="group flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-slate-200/70 bg-white/60 px-4 py-3.5 text-left transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10 dark:bg-[#0B1020]/40"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl icon-tile-3d text-white">
                          <FileText className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-slate-900 dark:text-white">
                            {doc.fileName}
                          </span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400">
                            {doc.subject || 'Document'} · {doc.pageCount} page
                            {doc.pageCount === 1 ? '' : 's'} · {Object.keys(doc.summaries).length}{' '}
                            summar{Object.keys(doc.summaries).length === 1 ? 'y' : 'ies'} ·
                            updated {relativeTime(doc.updatedAt)}
                          </span>
                        </span>
                        <ArrowRight
                          className="h-5 w-5 shrink-0 theme-accent-text transition-transform group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-5 rounded-3xl border border-dashed border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/50 px-6 py-8 text-center dark:bg-[#0B1020]/40">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No documents yet. Upload a PDF to get summaries and ask it questions.
                  </p>
                  <button
                    type="button"
                    onClick={() => setView('documents')}
                    className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-2xl btn-theme px-4 py-2.5 text-sm font-bold text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)]"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    Upload a PDF
                  </button>
                </div>
              )}
            </article>

            <article
              aria-label="YouTube library"
              className="landing-glass-card rounded-[1.75rem] border border-white/40 p-6 shadow-md dark:border-white/10"
            >
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                    YouTube library
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {youtubeItems.length} video{youtubeItems.length === 1 ? '' : 's'} turned into
                    study material.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('youtube')}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold theme-accent-text hover:underline"
                >
                  Open YouTube learning
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {recentVideos.length > 0 ? (
                <ul className="mt-5 space-y-3">
                  {recentVideos.map((item) => {
                    const duration = formatDuration(item.durationSec);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setView('youtube')}
                          aria-label={`Open video notes for ${item.title}`}
                          className="group flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-slate-200/70 bg-white/60 px-4 py-3.5 text-left transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10 dark:bg-[#0B1020]/40"
                        >
                          {item.thumbnailUrl ? (
                            <img decoding="async"
                              src={item.thumbnailUrl}
                              alt=""
                              aria-hidden="true"
                              className="h-11 w-16 shrink-0 rounded-xl object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl icon-tile-3d text-white">
                              <Play className="h-5 w-5" aria-hidden="true" />
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-slate-900 dark:text-white">
                              {item.title}
                            </span>
                            <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                              {item.author}
                              {duration ? ` · ${duration}` : ''} ·{' '}
                              {Object.keys(item.generatedNotes).length} note set
                              {Object.keys(item.generatedNotes).length === 1 ? '' : 's'} · updated{' '}
                              {relativeTime(item.updatedAt)}
                            </span>
                          </span>
                          <ArrowRight
                            className="h-5 w-5 shrink-0 theme-accent-text transition-transform group-hover:translate-x-1"
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mt-5 rounded-3xl border border-dashed border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/50 px-6 py-8 text-center dark:bg-[#0B1020]/40">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No videos yet. Paste a lecture link to generate notes and questions.
                  </p>
                  <button
                    type="button"
                    onClick={() => setView('youtube')}
                    className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-2xl btn-theme px-4 py-2.5 text-sm font-bold text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)]"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Watch &amp; Learn
                  </button>
                </div>
              )}
            </article>
          </section>

          {/* ------------------------------------------- Flashcard sets */}
          {sortedFlashcardSets.length > 0 && (
            <section aria-label="Flashcard sets">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="font-display type-h2 font-extrabold text-slate-900 dark:text-white">
                    Flashcard sets
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {flashcardSets.length} set{flashcardSets.length === 1 ? '' : 's'} ·{' '}
                    {stats.cardsLearned.toLocaleString()} card
                    {stats.cardsLearned === 1 ? '' : 's'} learned in total.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('flashcards')}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold theme-accent-text hover:underline"
                >
                  Review flashcards
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {sortedFlashcardSets.slice(0, 6).map((set) => {
                  const totalCards = set.cards.length;
                  const percent =
                    totalCards > 0
                      ? Math.min(100, Math.round((set.learnedCount / totalCards) * 100))
                      : 0;
                  return (
                    <button
                      key={set.id}
                      type="button"
                      onClick={() => setView('flashcards')}
                      aria-label={`Review flashcard set ${set.title}`}
                      className="landing-glass-card card-3d group cursor-pointer rounded-3xl border border-white/40 p-5 text-left shadow-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10"
                    >
                      <span className="flex items-start gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl icon-tile-3d text-white">
                          <Layers className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="font-display block truncate text-lg font-bold text-slate-900 dark:text-white">
                            {set.title}
                          </span>
                          <span className="block text-xs capitalize text-slate-500 dark:text-slate-400">
                            From {set.sourceType} · updated {relativeTime(set.updatedAt)}
                          </span>
                        </span>
                        <ArrowRight
                          className="h-5 w-5 shrink-0 theme-accent-text transition-transform group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="mt-4 block h-2.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                        <span
                          className="progress-theme block h-full rounded-full"
                          style={{ width: `${percent}%` }}
                        />
                      </span>
                      <span className="mt-2 block text-sm text-slate-500 dark:text-slate-400">
                        {set.learnedCount} of {totalCards} cards learned · {percent}%
                        {set.revisionCount > 0
                          ? ` · ${set.revisionCount} to revise`
                          : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* ---------------------------------------------- Explore subjects */}
      <section aria-label="Explore subjects">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display type-h2 font-extrabold text-slate-900 dark:text-white">
              Explore subjects
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Add a new subject to your learning list.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setView('subjects')}
            className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold theme-accent-text hover:underline"
          >
            View all subjects
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SUBJECT_CATEGORIES.map((category) => {
            const image = CATEGORY_IMAGES[category.id];
            const fallback = CATEGORY_FALLBACKS[category.id] ?? {
              icon: BookOpen,
              gradient: 'from-[var(--accent)] to-[var(--accent-2)]',
            };
            const FallbackIcon = fallback.icon;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setView('subjects')}
                aria-label={`Explore ${category.name} subjects`}
                className="card-3d group relative cursor-pointer overflow-hidden rounded-3xl text-left shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)]"
              >
                {image ? (
                  <img decoding="async"
                    src={image}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 bg-gradient-to-br ${fallback.gradient}`}
                  />
                )}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0B1020]/50 to-transparent"
                />
                <span className="relative flex min-h-44 flex-col justify-end p-5">
                  {!image && (
                    <span className="mb-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 text-white backdrop-blur">
                      <FallbackIcon className="h-6 w-6" aria-hidden="true" />
                    </span>
                  )}
                  <span className="font-display flex items-center gap-1.5 text-xl font-extrabold text-white">
                    {category.name}
                    <ArrowRight
                      className="h-5 w-5 text-white/85 transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-1 text-sm leading-relaxed text-white/85">
                    {category.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
