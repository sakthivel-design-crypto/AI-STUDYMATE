import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  FileDown,
  FolderOpen,
  Loader2,
  Plus,
  Printer,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NoteItem } from '../types';
import { exportNotePdf } from '../utils/exportUtils';

export const NotesView: React.FC = () => {
  const { user, documents, notes, saveNote, deleteNote, notify } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [folderFilter, setFolderFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');

  const [title, setTitle] = useState('');
  const [folder, setFolder] = useState('General');
  const [tagsText, setTagsText] = useState('');
  const [content, setContent] = useState('');
  const [linkedDocId, setLinkedDocId] = useState('');
  const [bookmarked, setBookmarked] = useState(false);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? null,
    [notes, selectedId]
  );

  // Sync editor fields when switching notes
  useEffect(() => {
    if (activeNote) {
      setTitle(activeNote.title);
      setFolder(activeNote.folder);
      setTagsText(activeNote.tags.join(', '));
      setContent(activeNote.content);
      setLinkedDocId(activeNote.linkedDocId || '');
      setBookmarked(activeNote.bookmarked);
    }
  }, [activeNote?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const autosaveTimer = useRef<number | null>(null);

  const scheduleAutosave = (nextFields: {
    title: string;
    folder: string;
    tagsText: string;
    content: string;
    linkedDocId: string;
    bookmarked: boolean;
  }) => {
    if (!activeNote) return;
    setSaveState('saving');
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(async () => {
      const linkedDoc = documents.find((d) => d.id === nextFields.linkedDocId);
      const updated: NoteItem = {
        ...activeNote,
        title: nextFields.title.trim() || 'Untitled Note',
        folder: nextFields.folder.trim() || 'General',
        tags: nextFields.tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 10),
        content: nextFields.content,
        bookmarked: nextFields.bookmarked,
        linkedDocId: linkedDoc?.id,
        linkedDocName: linkedDoc?.fileName,
        updatedAt: new Date().toISOString(),
      };
      await saveNote(updated);
      setSaveState('saved');
    }, 550);
  };

  const handleCreateNote = async () => {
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
    setSaveState('saved');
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
      const linkedDoc = documents.find((d) => d.id === activeNote.linkedDocId);
      await exportNotePdf(activeNote.title, activeNote.content, {
        folder: activeNote.folder,
        tags: activeNote.tags,
        updatedAt: activeNote.updatedAt,
        linkedDocName: linkedDoc?.fileName,
      });
      notify('Note exported as PDF successfully!', 'success');
    } catch {
      notify('Could not export note as PDF right now.', 'warning');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Notes &amp; Materials
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Organize digital notes by folder and tags, link PDFs or AI summaries, autosave changes, and print to PDF.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreateNote}
          className="self-start sm:self-auto min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New Note
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Note List & Filters */}
        <aside className="no-print lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes or tags…"
              className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 text-xs"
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
                    ? 'bg-[#1875AD] text-white'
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
                  onClick={() => setSelectedId(n.id)}
                  className={`w-full text-left rounded-xl p-3 border transition-colors ${
                    activeNote?.id === n.id
                      ? 'border-[#1875AD] bg-[#DDF3FF]/50 dark:bg-[#87CEEB]/12'
                      : 'border-slate-100 dark:border-slate-800 hover:border-[#B8E3F5]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{n.title}</p>
                    {n.bookmarked && <Bookmark className="w-3.5 h-3.5 text-[#E63946] shrink-0" fill="currentColor" aria-hidden="true" />}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                    {n.folder} · {new Date(n.updatedAt).toLocaleDateString()}
                  </p>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Note Editor */}
        <section className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          {!activeNote ? (
            <div className="text-center py-14 space-y-3">
              <FolderOpen className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Select or create a note
              </p>
              <button
                type="button"
                onClick={handleCreateNote}
                className="min-h-[38px] rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white"
              >
                Create First Note
              </button>
            </div>
          ) : (
            <>
              <div className="no-print flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {saveState === 'saving' ? 'Saving changes…' : 'All changes saved'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Bookmark note"
                    onClick={() => {
                      const next = !bookmarked;
                      setBookmarked(next);
                      scheduleAutosave({ title, folder, tagsText, content, linkedDocId, bookmarked: next });
                    }}
                    className={`p-2 rounded-lg border ${
                      bookmarked ? 'border-[#E63946]/40 text-[#E63946] bg-[#E63946]/10' : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" fill={bookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={exportingPdf}
                    onClick={handlePdfExport}
                    className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" aria-hidden="true" />}
                    {exportingPdf ? 'Exporting...' : 'Export PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteNote(activeNote.id);
                      setSelectedId(null);
                    }}
                    aria-label="Delete note"
                    className="p-2 rounded-lg text-slate-400 hover:text-[#E63946]"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  scheduleAutosave({ title: val, folder, tagsText, content, linkedDocId, bookmarked });
                }}
                placeholder="Note title…"
                className="w-full font-display text-xl font-bold text-slate-900 dark:text-white bg-transparent border-0 focus:outline-none"
              />

              <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={folder}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFolder(val);
                    scheduleAutosave({ title, folder: val, tagsText, content, linkedDocId, bookmarked });
                  }}
                  placeholder="Folder (e.g. Physics)"
                  className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                />
                <div className="relative">
                  <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTagsText(val);
                      scheduleAutosave({ title, folder, tagsText: val, content, linkedDocId, bookmarked });
                    }}
                    placeholder="tags, comma, separated"
                    className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-2.5 text-xs"
                  />
                </div>
                <select
                  aria-label="Attach PDF document"
                  value={linkedDocId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLinkedDocId(val);
                    scheduleAutosave({ title, folder, tagsText, content, linkedDocId: val, bookmarked });
                  }}
                  className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs"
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
                onChange={(e) => {
                  const val = e.target.value;
                  setContent(val);
                  scheduleAutosave({ title, folder, tagsText, content: val, linkedDocId, bookmarked });
                }}
                placeholder="Write your study notes, formulas, summaries, or exam takeaways here…"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-4 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
};
