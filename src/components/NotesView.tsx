import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SectionScene } from './SectionScene';
import {
  Bookmark,
  Check,
  FileDown,
  FolderOpen,
  Loader2,
  Plus,
  Save,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NoteItem } from '../types';
import { exportNotePdf } from '../utils/exportUtils';
import { draftFromNote, isBlankNote, isNoteDraftDirty, normalizeDraft } from '../utils/noteDraft';
import { NoteStudyActions } from './NoteStudyActions';
import { FormattedProse } from './FormattedProse';

export const NotesView: React.FC = () => {
  const { user, documents, notes, saveNote, deleteNote, notify } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [folderFilter, setFolderFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [folder, setFolder] = useState('General');
  const [tagsText, setTagsText] = useState('');
  const [content, setContent] = useState('');
  const [linkedDocId, setLinkedDocId] = useState('');
  const [bookmarked, setBookmarked] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? null,
    [notes, selectedId]
  );

  const draft = useMemo(
    () => ({ title, folder, tagsText, content, linkedDocId, bookmarked }),
    [title, folder, tagsText, content, linkedDocId, bookmarked]
  );
  const isDirty = activeNote ? isNoteDraftDirty(draft, activeNote) : false;
  const saveState: 'saving' | 'unsaved' | 'saved' = isSaving
    ? 'saving'
    : isDirty
      ? 'unsaved'
      : 'saved';

  // Sync editor fields when switching notes
  useEffect(() => {
    if (activeNote) {
      const fields = draftFromNote(activeNote);
      setTitle(fields.title);
      setFolder(fields.folder);
      setTagsText(fields.tagsText);
      setContent(fields.content);
      setLinkedDocId(fields.linkedDocId);
      setBookmarked(fields.bookmarked);
      setLastSavedAt(activeNote.updatedAt);
    }
  }, [activeNote?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Notes may arrive after mount (cloud load): open the first one.
  useEffect(() => {
    if (!selectedId && notes.length > 0) setSelectedId(notes[0].id);
  }, [notes, selectedId]);

  // Warn before leaving the tab with unsaved changes.
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  /** Explicit save of the current draft (guest local / signed-in cloud via saveNote). */
  const handleSave = useCallback(
    async (options?: { silent?: boolean }): Promise<boolean> => {
      if (!activeNote || isSaving) return false;
      const normalized = normalizeDraft(draft);
      const linkedDoc = documents.find((d) => d.id === normalized.linkedDocId);
      const now = new Date().toISOString();
      const updated: NoteItem = {
        ...activeNote,
        title: normalized.title,
        folder: normalized.folder,
        tags: normalized.tagsText ? normalized.tagsText.split(', ') : [],
        content: normalized.content,
        bookmarked: normalized.bookmarked,
        linkedDocId: linkedDoc?.id,
        linkedDocName: linkedDoc?.fileName,
        updatedAt: now,
      };
      setIsSaving(true);
      try {
        await saveNote(updated);
        setLastSavedAt(now);
        if (!options?.silent) notify('Note saved.', 'success');
        return true;
      } catch {
        notify('Could not save this note right now. Your changes are still in the editor.', 'warning');
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [activeNote, draft, documents, isSaving, notify, saveNote]
  );

  // Autosave: typing persists (debounced) without pressing Save, so a
  // refresh or app close mid-edit never loses the draft.
  useEffect(() => {
    if (!isDirty || isSaving) return;
    const timer = window.setTimeout(() => {
      void handleSave({ silent: true });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isDirty, isSaving, handleSave]);

  // Safety net: leaving Notes for another section flushes unsaved changes
  // instead of silently discarding the draft.
  const flushRef = useRef({ isDirty, handleSave });
  flushRef.current = { isDirty, handleSave };
  useEffect(
    () => () => {
      if (flushRef.current.isDirty) void flushRef.current.handleSave({ silent: true });
    },
    []
  );

  // Ctrl/Cmd+S saves instead of opening the browser save dialog.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (isDirty) void handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, isDirty]);

  const focusTitle = () => {
    window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    });
  };

  /**
   * Create the next note: saves the current one first when it has unsaved
   * changes, then opens a fresh blank note ready to write.
   */
  const handleCreateNote = async () => {
    if (activeNote && isBlankNote(activeNote) && !isDirty) {
      notify('This note is still blank — write here first, then create the next one.', 'info');
      focusTitle();
      return;
    }
    if (activeNote && isDirty) {
      const saved = await handleSave({ silent: true });
      if (!saved) return;
      notify('Previous note saved. New blank note ready.', 'success');
    }
    const now = new Date().toISOString();
    const note: NoteItem = {
      id: `note_${Date.now()}`,
      ownerId: user?.uid || 'guest',
      title: 'Untitled Study Note',
      folder: folderFilter !== 'All' && folderFilter !== 'Bookmarked' ? folderFilter : 'General',
      tags: [],
      content: '',
      bookmarked: false,
      sourceKind: 'manual',
      createdAt: now,
      updatedAt: now,
    };
    await saveNote(note);
    setSelectedId(note.id);
    setTitle(note.title);
    setFolder(note.folder);
    setTagsText('');
    setContent('');
    setLinkedDocId('');
    setBookmarked(false);
    setLastSavedAt(now);
    focusTitle();
  };

  /** Opening another note saves unsaved changes in the current one first. */
  const handleSelectNote = async (id: string) => {
    if (id === selectedId) return;
    if (activeNote && isDirty) {
      const saved = await handleSave({ silent: true });
      if (!saved) return;
    }
    setSelectedId(id);
  };

  const handleDeleteNote = () => {
    if (!activeNote) return;
    if (!window.confirm(`Delete "${activeNote.title}"? This cannot be undone.`)) return;
    const remaining = notes.filter((n) => n.id !== activeNote.id);
    void deleteNote(activeNote.id);
    setSelectedId(remaining[0]?.id ?? null);
  };

  const folders = useMemo(() => {
    const set = new Set<string>(['All', 'Bookmarked']);
    for (const n of notes) set.add(n.folder || 'General');
    return Array.from(set);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (folderFilter === 'Bookmarked' && !n.bookmarked) return false;
      if (folderFilter !== 'All' && folderFilter !== 'Bookmarked' && n.folder !== folderFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [notes, folderFilter, searchQuery]);

  const [exportingPdf, setExportingPdf] = useState(false);

  const handlePdfExport = async () => {
    if (!activeNote || exportingPdf) {
      if (!activeNote) notify('Select a note to export as PDF.', 'info');
      return;
    }
    setExportingPdf(true);
    try {
      const normalized = normalizeDraft(draft);
      const linkedDoc = documents.find((d) => d.id === normalized.linkedDocId);
      await exportNotePdf(normalized.title, normalized.content, {
        folder: normalized.folder,
        tags: normalized.tagsText ? normalized.tagsText.split(', ') : [],
        updatedAt: lastSavedAt ?? activeNote.updatedAt,
        linkedDocName: linkedDoc?.fileName,
      });
      notify('Note exported as PDF successfully!', 'success');
    } catch {
      notify('Could not export note as PDF right now.', 'warning');
    } finally {
      setExportingPdf(false);
    }
  };

  const savedTimeLabel = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : null;

  const saveButton = (className: string) => (
    <button
      type="button"
      onClick={() => void handleSave()}
      disabled={!isDirty || isSaving}
      aria-keyshortcuts="Control+s Meta+s"
      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-bold text-white transition-opacity disabled:opacity-50 cursor-pointer disabled:cursor-default ${className}`}
    >
      {isSaving ? (
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      ) : saveState === 'saved' ? (
        <Check className="w-4 h-4" aria-hidden="true" />
      ) : (
        <Save className="w-4 h-4" aria-hidden="true" />
      )}
      {isSaving ? 'Saving…' : saveState === 'saved' ? 'Saved' : 'Save Note'}
    </button>
  );

  const createNextButton = (className: string, label: string) => (
    <button
      type="button"
      onClick={() => void handleCreateNote()}
      disabled={isSaving}
      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[color:var(--accent)] px-4 text-xs font-bold theme-accent-text transition-opacity disabled:opacity-50 cursor-pointer ${className}`}
    >
      <Plus className="w-4 h-4" aria-hidden="true" />
      {label}
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="section-banner card-3d rounded-3xl p-5 sm:p-6 no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <SectionScene view="notes" />
        <div>
          <h1 className="type-h1 font-display font-bold text-white">
            Notes &amp; Materials
          </h1>
          <p className="mt-1 type-body text-white/85">
            Write a note, press Save, then create the next one. Organize by folder and tags, link PDFs or AI summaries, and print to PDF.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCreateNote()}
          className="self-start sm:self-auto min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white px-4 text-xs font-bold text-[color:var(--accent-ink)] shadow-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New Note
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Note List & Filters */}
        <aside className="card-theme card-3d no-print lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes or tags…"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {folders.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFolderFilter(f)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  folderFilter === f
                    ? 'btn-theme text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
            {filteredNotes.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                No notes yet. Click &ldquo;New Note&rdquo; or save an answer from AI Tutor / YouTube Learning.
              </p>
            ) : (
              filteredNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void handleSelectNote(n.id)}
                  aria-current={activeNote?.id === n.id ? 'true' : undefined}
                  className={`w-full text-left rounded-xl p-3 border transition-colors ${
                    activeNote?.id === n.id
                      ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)]'
                      : 'border-slate-100 dark:border-slate-800 hover:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{n.title}</p>
                    {n.bookmarked && <Bookmark className="w-3.5 h-3.5 text-[#E63946] shrink-0" fill="currentColor" aria-hidden="true" />}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                    {n.folder} · {new Date(n.updatedAt).toLocaleDateString()}
                    {activeNote?.id === n.id && isDirty ? ' · Unsaved changes' : ''}
                  </p>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Note Editor */}
        <section className="card-theme card-3d lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          {!activeNote ? (
            <div className="text-center py-14 space-y-3">
              <FolderOpen className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Select or create a note
              </p>
              <button
                type="button"
                onClick={() => void handleCreateNote()}
                className="min-h-[44px] rounded-xl btn-theme px-4 text-xs font-semibold text-white cursor-pointer"
              >
                Create First Note
              </button>
            </div>
          ) : (
            <>
              {/* Sticky editor toolbar: Save + Create Next stay reachable on mobile */}
              <div className="no-print sticky top-[4.5rem] lg:top-20 z-20 -mx-2 px-2 py-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {saveButton('btn-theme flex-1 sm:flex-none')}
                  {createNextButton('flex-1 sm:flex-none', 'Create Next Note')}
                  <span
                    role="status"
                    aria-live="polite"
                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                      saveState === 'unsaved'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full ${
                        saveState === 'unsaved' ? 'bg-amber-500' : 'bg-emerald-500'
                      } ${saveState === 'saving' ? 'animate-pulse' : ''}`}
                    />
                    {saveState === 'saving'
                      ? 'Saving…'
                      : saveState === 'unsaved'
                        ? 'Unsaved changes'
                        : savedTimeLabel
                          ? `Saved at ${savedTimeLabel}`
                          : 'All changes saved'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <NoteStudyActions
                    title={title.trim() || activeNote.title}
                    text={content}
                    sourceType="document"
                    sourceId={activeNote.id}
                  />
                  <button
                    type="button"
                    aria-label="Bookmark note"
                    aria-pressed={bookmarked}
                    onClick={() => setBookmarked(!bookmarked)}
                    className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border cursor-pointer ${
                      bookmarked ? 'border-[color:var(--accent)] text-[#E63946] bg-[#E63946]/10' : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" fill={bookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={exportingPdf}
                    onClick={handlePdfExport}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" aria-hidden="true" />}
                    {exportingPdf ? 'Exporting...' : 'Export PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteNote}
                    aria-label="Delete note"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:text-[#E63946] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <input
                ref={titleInputRef}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Note title…"
                aria-label="Note title"
                className="w-full font-display text-xl font-bold text-slate-900 dark:text-white bg-transparent border-0 focus:outline-none"
              />

              <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  placeholder="Folder (e.g. Physics)"
                  aria-label="Note folder"
                  className="min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
                <div className="relative">
                  <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="tags, comma, separated"
                    aria-label="Note tags, comma separated"
                    className="w-full min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-2.5 text-sm"
                  />
                </div>
                <select
                  aria-label="Attach PDF document"
                  value={linkedDocId}
                  onChange={(e) => setLinkedDocId(e.target.value)}
                  className="min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-sm"
                >
                  <option value="">No linked PDF</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fileName}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                rows={14}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write your study notes, formulas, summaries, or exam takeaways here… Then press Save Note."
                aria-label="Note content"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-4 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
              />

              {/* Bottom actions for thumb reach after writing on mobile */}
              <div className="no-print flex flex-wrap gap-2">
                {saveButton('btn-theme flex-1 sm:flex-none')}
                {createNextButton('flex-1 sm:flex-none', 'Save & Create Next Note')}
              </div>

              {content.trim() && (
                <details className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
                  <summary className="min-h-[44px] cursor-pointer font-display text-sm font-bold text-slate-900 dark:text-white">
                    Formatted preview
                  </summary>
                  <FormattedProse content={content} className="mt-2" />
                </details>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
