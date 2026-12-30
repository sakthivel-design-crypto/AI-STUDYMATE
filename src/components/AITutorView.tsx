import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  FileText,
  GitBranch,
  Lightbulb,
  MessageSquareText,
  Network,
  Plus,
  Search,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { streamAiText } from '../services/aiClient';
import { rankChunksForQuery } from '../utils/pdfUtils';
import { FormattedProse } from './FormattedProse';
import { VisualStudioModal } from './VisualStudioModal';
import type { ChatMessage, LanguageOption, TutorChatSession, TutorMode } from '../types';

const TUTOR_MODES: Array<{ id: TutorMode; label: string }> = [
  { id: 'simple', label: 'Simple' },
  { id: 'detailed', label: 'Detailed' },
  { id: 'exam', label: 'Exam Ready' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'step_by_step', label: 'Step-by-Step' },
  { id: 'revision', label: 'Revision' },
];

export const AITutorView: React.FC = () => {
  const {
    user,
    documents,
    tutorSessions,
    saveTutorSession,
    deleteTutorSession,
    saveNote,
    preferredLanguage,
    notify,
  } = useApp();

  const [activeId, setActiveId] = useState<string | null>(tutorSessions[0]?.id ?? null);
  const [searchQuery, setSearchQuery] = useState('');
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<TutorMode>('detailed');
  const [language, setLanguage] = useState<LanguageOption>(preferredLanguage);
  const [hintsFirst, setHintsFirst] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [streamDraft, setStreamDraft] = useState('');
  const [streamStage, setStreamStage] = useState('');
  const tutorAbortRef = useRef<AbortController | null>(null);
  const [visualTarget, setVisualTarget] = useState<{ title: string; text: string; mode: 'mindmap' | 'flowchart' } | null>(null);

  useEffect(() => () => tutorAbortRef.current?.abort(), []);

  const activeSession = useMemo(
    () => tutorSessions.find((s) => s.id === activeId) ?? null,
    [tutorSessions, activeId]
  );

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tutorSessions;
    return tutorSessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [tutorSessions, searchQuery]);

  const startNewChat = () => {
    setActiveId(null);
    setInput('');
  };

  const stopStreaming = () => {
    tutorAbortRef.current?.abort();
    tutorAbortRef.current = null;
    setSending(false);
    setStreamDraft('');
    setStreamStage('');
  };

  const sendMessage = async (questionOverride?: string) => {
    const text = (questionOverride ?? input).trim();
    if (!text || sending) return;
    tutorAbortRef.current?.abort();
    const controller = new AbortController();
    tutorAbortRef.current = controller;

    setSending(true);
    setStreamDraft('');
    setStreamStage('Connecting to AI Tutor...');
    setInput('');

    const uid = user?.uid || 'guest';
    const docId = activeSession?.docId || selectedDocId || '';
    const linkedDoc = documents.find((d) => d.id === docId);

    const userMsg: ChatMessage = {
      id: `tm_${Date.now()}_u`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    const baseSession: TutorChatSession = activeSession ?? {
      id: `tutor_${Date.now()}`,
      ownerId: uid,
      title: text.slice(0, 60),
      mode,
      language,
      hintsFirst,
      docId: linkedDoc?.id,
      docName: linkedDoc?.fileName,
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const withUser: TutorChatSession = {
      ...baseSession,
      mode,
      language,
      hintsFirst,
      messages: [...baseSession.messages, userMsg],
      updatedAt: new Date().toISOString(),
    };
    setActiveId(withUser.id);
    await saveTutorSession(withUser);

    try {
      const relevantChunks = linkedDoc ? rankChunksForQuery(linkedDoc.chunks, text, 4) : [];
      const contextText = relevantChunks.length
        ? relevantChunks.map((c) => `[${linkedDoc?.fileName || 'Document'} p. ${c.pageStart}] ${c.text}`).join('\n\n')
        : text;

      const streamed = await streamAiText({
        kind: 'tutor_reply',
        mode,
        language,
        title: linkedDoc?.fileName || 'AI Tutor',
        text: contextText,
        question: text,
        hintsFirst,
        history: withUser.messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        signal: controller.signal,
        onDelta: (acc) => {
          setStreamStage('Streaming reply...');
          setStreamDraft(acc);
        },
      });

      const assistantMsg: ChatMessage = {
        id: `tm_${Date.now()}_a`,
        role: 'assistant',
        content: streamed.trim() || 'I did not receive any response text. Please retry.',
        citations: relevantChunks.map((c) => ({
          fileName: linkedDoc?.fileName || 'Document',
          pageStart: c.pageStart,
          pageEnd: c.pageEnd,
          excerpt: c.text.slice(0, 180),
        })),
        createdAt: new Date().toISOString(),
      };
      await saveTutorSession({
        ...withUser,
        messages: [...withUser.messages, assistantMsg],
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      if ((err as { code?: string })?.code === 'CANCELLED') {
        return;
      }
      const msg = err instanceof Error ? err.message : 'AI Tutor is temporarily unavailable.';
      notify(msg, 'warning');
      const fallbackMsg: ChatMessage = {
        id: `tm_${Date.now()}_err`,
        role: 'assistant',
        content: `I could not reach the live AI service right now (${msg}). Please retry in a moment or check your connection.`,
        createdAt: new Date().toISOString(),
      };
      await saveTutorSession({
        ...withUser,
        messages: [...withUser.messages, fallbackMsg],
        updatedAt: new Date().toISOString(),
      });
    } finally {
      if (tutorAbortRef.current === controller) {
        tutorAbortRef.current = null;
      }
      setSending(false);
      setStreamDraft('');
      setStreamStage('');
    }
  };

  const handleSaveToNotes = async (msg: ChatMessage) => {
    const now = new Date().toISOString();
    await saveNote({
      id: `note_${Date.now()}`,
      ownerId: user?.uid || 'guest',
      title: activeSession ? `Tutor: ${activeSession.title}` : 'AI Tutor Explanation',
      folder: 'AI Tutor',
      tags: ['tutor', mode],
      content: msg.content,
      bookmarked: false,
      linkedDocId: activeSession?.docId,
      linkedDocName: activeSession?.docName,
      sourceKind: 'tutor',
      createdAt: now,
      updatedAt: now,
    });
    notify('Saved explanation to Notes & Materials.', 'success');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[68vh]">
      {/* Left History Sidebar */}
      <aside className="lg:col-span-4 xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-base font-bold text-slate-900 dark:text-white">
            AI Tutor Chats
          </h1>
          <button
            type="button"
            onClick={startNewChat}
            className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            New
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations…"
            className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 max-h-[360px] lg:max-h-none">
          {filteredSessions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 p-3 text-center">
              No saved tutor conversations yet. Ask any question to begin.
            </p>
          ) : (
            filteredSessions.map((s) => (
              <div
                key={s.id}
                className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 cursor-pointer transition-colors ${
                  activeId === s.id
                    ? 'bg-[#DDF3FF]/75 dark:bg-[#87CEEB]/15 text-slate-900 dark:text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                }`}
                onClick={() => {
                  setActiveId(s.id);
                  setMode(s.mode);
                  setLanguage(s.language);
                  setHintsFirst(s.hintsFirst);
                }}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{s.title}</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 capitalize">
                    {s.mode.replace('_', ' ')} · {s.messages.length} msgs
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteTutorSession(s.id);
                    if (activeId === s.id) setActiveId(null);
                  }}
                  aria-label="Delete chat"
                  className="opacity-60 hover:opacity-100 text-slate-400 hover:text-[#E63946] p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="lg:col-span-8 xl:col-span-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
        {/* Controls Toolbar */}
        <div className="border-b border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {TUTOR_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                  mode === m.id
                    ? 'bg-[#1875AD] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-[#DDF3FF]/70'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <select
              aria-label="Tutor language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageOption)}
              className="min-h-[32px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="english">English</option>
              <option value="tamil">தமிழ் (Tamil)</option>
              <option value="simple_english">Simple English</option>
            </select>

            <button
              type="button"
              onClick={() => setHintsFirst((h) => !h)}
              className={`min-h-[32px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                hintsFirst
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
              Hints First
            </button>

            {documents.length > 0 && (
              <select
                aria-label="Attach document for grounded answers"
                value={activeSession?.docId || selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="min-h-[32px] max-w-[170px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="">General Knowledge</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    PDF: {d.fileName}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 min-h-[360px] max-h-[540px]">
          {(!activeSession || activeSession.messages.length === 0) ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-8 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#DDF3FF]/80 dark:bg-[#87CEEB]/15 text-[#1875AD] dark:text-[#87CEEB] flex items-center justify-center">
                <MessageSquareText className="w-7 h-7" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Ask Your Personal AI Tutor
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md">
                  Get clear explanations in English or Tamil, step-by-step problem solving, hints before answers, or grounded answers cited from your uploaded PDFs.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                {[
                  'Explain Newton’s second law with an everyday example',
                  'Solve x² - 5x + 6 = 0 step by step',
                  'What is the difference between RAM and ROM?',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="rounded-xl border border-[#B8E3F5] dark:border-slate-700 bg-[#F8FCFF] dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:border-[#1875AD] transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeSession.messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm ${
                    msg.role === 'user'
                      ? 'bg-[#1875AD] text-white'
                      : 'border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {msg.role === 'assistant' ? (
                    <div className="space-y-3">
                      <FormattedProse content={msg.content} />
                      {msg.citations && msg.citations.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap gap-1.5">
                          {msg.citations.map((c, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#DDF3FF]/70 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-[#1875AD] dark:text-[#87CEEB]"
                            >
                              <FileText className="w-3 h-3" aria-hidden="true" />
                              {c.fileName} p.{c.pageStart}
                              {c.pageEnd > c.pageStart ? `–${c.pageEnd}` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => handleSaveToNotes(msg)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:underline cursor-pointer"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          Save to Notes
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setVisualTarget({
                              title: activeSession?.title || 'Tutor Topic',
                              text: msg.content,
                              mode: 'mindmap',
                            })
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:underline cursor-pointer"
                        >
                          <Network className="w-3.5 h-3.5" aria-hidden="true" />
                          Mind Map
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setVisualTarget({
                              title: activeSession?.title || 'Tutor Topic',
                              text: msg.content,
                              mode: 'flowchart',
                            })
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:underline cursor-pointer"
                        >
                          <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                          Flowchart
                        </button>
                      </div>
                      {msg.followUps && msg.followUps.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {msg.followUps.map((fq, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => sendMessage(fq)}
                              className="rounded-lg border border-[#B8E3F5] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-300 hover:border-[#1875AD]"
                            >
                              {fq}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  )}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="flex justify-start">
              <div className="max-w-[88%] rounded-2xl border border-[#75CFF0]/50 bg-[#EDF9FF]/80 dark:bg-[#0B283C]/80 px-4 py-3 text-sm text-[#123B56] dark:text-[#EDF8FE] space-y-2">
                {streamDraft ? (
                  <FormattedProse content={streamDraft} />
                ) : (
                  <p className="text-xs text-[#0D78AD] dark:text-[#75CFF0] font-medium">
                    {streamStage || 'Thinking through your question…'}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="border-t border-slate-200 dark:border-slate-800 p-3.5 flex items-end gap-2.5"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Ask a question, paste a problem, or request a step-by-step explanation…"
            className="flex-1 min-h-[42px] max-h-32 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
          />
          {sending ? (
            <button
              type="button"
              onClick={stopStreaming}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#E63946] px-4 text-xs font-semibold text-white hover:opacity-90 shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Send
            </button>
          )}
        </form>
      </section>

      {visualTarget && (
        <VisualStudioModal
          open={Boolean(visualTarget)}
          onClose={() => setVisualTarget(null)}
          title={visualTarget.title}
          sourceText={visualTarget.text}
          language={language}
          initialMode={visualTarget.mode}
        />
      )}
    </div>
  );
};
