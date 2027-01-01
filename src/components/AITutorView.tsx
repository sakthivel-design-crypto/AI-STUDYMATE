import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PantherRobotMascot } from './SectionScene';
import { TalkingPanther, playPantherRoar } from './TalkingPanther';
import {
  BookmarkPlus,
  FileText,
  GitBranch,
  Lightbulb,
  Mic,
  Network,
  Plus,
  RefreshCw,
  Search,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildLocalTutorFallback, requestTutorReply } from '../services/aiClient';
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


/* ------------------------------------------------------------------ */
/* Voice: Web Speech API (recognition + deep panther TTS + growl)     */
/* ------------------------------------------------------------------ */

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Strip markdown/code/links so the panther speaks clean prose. */
function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Split into sentence chunks so long answers are not cut off by Chrome. */
function chunkForSpeech(text: string, maxLen = 180): string[] {
  const sentences = text.match(/[^.!?।]+[.!?।]+|\S[^.!?।]*$/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if (current && current.length + piece.length + 1 > maxLen) {
      chunks.push(current);
      current = piece;
    } else {
      current = current ? `${current} ${piece}` : piece;
    }
    while (current.length > maxLen) {
      chunks.push(current.slice(0, maxLen));
      current = current.slice(maxLen).trim();
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

const DEEP_VOICE_HINTS = [
  'ravi', 'hemant', 'david', 'daniel', 'george', 'james', 'male', 'deep',
  'google uk english male', 'microsoft prabhat', 'prabhat',
];
const LIGHT_VOICE_HINTS = ['female', 'zira', 'samantha', 'veena', 'heera', 'priya', 'aria', 'jenny'];

/** Pick the deepest available voice for the language (ta-IN or en-IN/en). */
function pickPantherVoice(lang: 'en-IN' | 'ta-IN'): SpeechSynthesisVoice | null {
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    const prefix = lang.slice(0, 2).toLowerCase();
    const scored = voices
      .map((voice) => {
        const name = voice.name.toLowerCase();
        const voiceLang = voice.lang.toLowerCase().replace('_', '-');
        let score = 0;
        if (voiceLang === lang.toLowerCase()) score += 40;
        else if (voiceLang.startsWith(prefix)) score += 25;
        else if (prefix === 'en' && voiceLang.startsWith('en')) score += 10;
        else return { voice, score: -1 };
        if (DEEP_VOICE_HINTS.some((hint) => name.includes(hint))) score += 15;
        if (LIGHT_VOICE_HINTS.some((hint) => name.includes(hint))) score -= 10;
        if (voice.default) score += 2;
        return { voice, score };
      })
      .filter((entry) => entry.score >= 0)
      .sort((a, b) => b.score - a.score);
    return scored[0]?.voice ?? null;
  } catch {
    return null;
  }
}

export const AITutorView: React.FC = () => {
  const {
    user,
    documents,
    tutorSessions,
    saveTutorSession,
    deleteTutorSession,
    saveNote,
    notify,
  } = useApp();

  const [activeId, setActiveId] = useState<string | null>(tutorSessions[0]?.id ?? null);
  const [searchQuery, setSearchQuery] = useState('');
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<TutorMode>('detailed');
  const [language, setLanguage] = useState<LanguageOption>('english');
  const [hintsFirst, setHintsFirst] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  // Last failed/stopped exchange, so its fallback message gets a Retry button.
  const [failedRetry, setFailedRetry] = useState<{ question: string; sessionId: string; messageId: string } | null>(null);
  const tutorAbortRef = useRef<AbortController | null>(null);
  const [visualTarget, setVisualTarget] = useState<{ title: string; text: string; mode: 'mindmap' | 'flowchart' } | null>(null);

  // Voice: deep panther TTS (default ON, starts only after a user send/tap),
  // mic question input, and a one-time synthesized growl intro.
  const [soundOn, setSoundOn] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'ta-IN'>('en-IN');
  const [voiceStatus, setVoiceStatus] = useState('');
  const [lastAnswer, setLastAnswer] = useState('');
  const soundOnRef = useRef(true);
  const interactedRef = useRef(false);
  const growlPlayedRef = useRef(false);
  const speechTokenRef = useRef(0);
  // Incremented on every TTS word boundary; TalkingPanther reads it in its
  // animation loop so the jaw snaps in sync with the spoken words.
  const speechPulseRef = useRef(0);
  const greetingIndexRef = useRef(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef('');

  useEffect(
    () => () => {
      tutorAbortRef.current?.abort();
      recognitionRef.current?.abort();
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // TTS unavailable — nothing to stop.
      }
    },
    []
  );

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
    // Aborting makes sendMessage land in its CANCELLED branch, which posts
    // a visible "stopped" message with a Retry button — never silent.
    tutorAbortRef.current?.abort();
  };


  const stopSpeaking = React.useCallback(() => {
    speechTokenRef.current += 1;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setSpeaking(false);
  }, []);

  /** Growl once (mutable with the voice toggle); returns ms to wait before TTS. */
  const maybeGrowl = React.useCallback((): number => {
    if (!soundOnRef.current || growlPlayedRef.current) return 0;
    growlPlayedRef.current = true;
    playPantherRoar(0.75);
    return 1050;
  }, []);

  const speakAnswer = React.useCallback(
    (rawText: string, opts?: { delayMs?: number; skipGrowl?: boolean; pitch?: number }) => {
      const text = stripMarkdownForSpeech(rawText);
      if (!text) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setVoiceStatus(
          'Voice playback is not supported in this browser. You can still read Black Panther\u2019s answer below \u2014 try Chrome for sound.'
        );
        return;
      }
      const isTamil = language === 'tamil' || /[\u0B80-\u0BFF]/.test(text);
      const lang: 'en-IN' | 'ta-IN' = isTamil ? 'ta-IN' : voiceLang;
      const chunks = chunkForSpeech(text);
      if (!chunks.length) return;

      const token = ++speechTokenRef.current;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      const delay = (opts?.skipGrowl ? 0 : maybeGrowl()) + (opts?.delayMs ?? 0);
      setSpeaking(true);
      const startSpeaking = () => {
        if (speechTokenRef.current !== token) return;
        const voice = pickPantherVoice(lang);
        chunks.forEach((chunk, index) => {
          const utterance = new SpeechSynthesisUtterance(chunk);
          utterance.lang = lang;
          if (voice) utterance.voice = voice;
          utterance.pitch = opts?.pitch ?? 0.65; // deep, powerful panther voice
          utterance.rate = 0.95;
          utterance.volume = 1;
          // Word boundaries drive the jaw; where unsupported, the
          // component's syllable oscillation still animates the mouth.
          utterance.onboundary = () => {
            speechPulseRef.current += 1;
          };
          utterance.onstart = () => {
            speechPulseRef.current += 1;
          };
          if (index === chunks.length - 1) {
            utterance.onend = () => {
              if (speechTokenRef.current === token) setSpeaking(false);
            };
            utterance.onerror = () => {
              if (speechTokenRef.current === token) setSpeaking(false);
            };
          }
          window.speechSynthesis.speak(utterance);
        });
        // Safety net: some browsers never fire onend — never leave the
        // panther "speaking" (mouth moving) forever.
        const estimatedMs = Math.min(180000, text.length * 110 + 6000);
        window.setTimeout(() => {
          if (speechTokenRef.current === token) setSpeaking(false);
        }, estimatedMs);
      };
      if (delay > 0) window.setTimeout(startSpeaking, delay);
      else startSpeaking();
    },
    [language, maybeGrowl, voiceLang]
  );
  const speakAnswerRef = useRef(speakAnswer);
  speakAnswerRef.current = speakAnswer;

  const toggleSound = () => {
    interactedRef.current = true;
    const next = !soundOn;
    setSoundOn(next);
    soundOnRef.current = next;
    if (!next) {
      stopSpeaking();
      setVoiceStatus('Black Panther voice muted. Answers will stay silent.');
    } else {
      setVoiceStatus('Black Panther voice on \u2014 answers will be spoken aloud.');
      maybeGrowl();
    }
  };

  const replayLastAnswer = () => {
    interactedRef.current = true;
    if (lastAnswer) speakAnswer(lastAnswer);
  };

  // Touch Black Panther: real synthesized roar, then a deep-voice greeting
  // (rotating lines; Tamil when Tamil is the tutor/voice language).
  const handlePantherTap = () => {
    interactedRef.current = true;
    if (!soundOnRef.current) {
      setVoiceStatus(
        language === 'tamil'
          ? 'Black Panther குரல் முடக்கப்பட்டுள்ளது — கர்ஜனையைக் கேட்க Voice On அழுத்தவும்.'
          : 'Black Panther voice is muted — tap Voice On to hear his roar.'
      );
      return;
    }
    stopSpeaking();
    growlPlayedRef.current = true; // the tap roar replaces the intro growl
    const roarMs = playPantherRoar(1);
    const useTamil = language === 'tamil' || voiceLang === 'ta-IN';
    const lines = useTamil
      ? [
          'வணக்கம்! நான் பிளாக் பாந்தர், உங்கள் AI ஆசிரியர். எந்தக் கேள்வியையும் கேளுங்கள், நான் விளக்குகிறேன்.',
          'நான் தயார்! இன்று எந்தப் பாடத்தைக் கற்றுக்கொள்ளலாம்? கேள்வியைத் தட்டச்சு செய்யுங்கள் அல்லது மைக் அழுத்திப் பேசுங்கள்.',
          'தைரியமாகக் கேளுங்கள்! கடினமான கருத்தையும் எளிமையாகப் புரியவைப்பேன்.',
          'வணக்கம் மாணவரே! படிப்பில் வெற்றி பெற நான் உங்களுடன் இருக்கிறேன். தொடங்கலாமா?',
        ]
      : [
          'Hello! I am Black Panther, your AI tutor. Ask me anything, and I will explain it step by step.',
          'I am ready! What shall we master today? Type your question, or tap the mic and speak.',
          'No question is too tough. Ask boldly, and we will break it down together.',
          'Welcome, student! I am here to help you learn faster and remember longer. Shall we begin?',
        ];
    const line = lines[greetingIndexRef.current % lines.length];
    greetingIndexRef.current += 1;
    setVoiceStatus(line);
    speakAnswer(line, { delayMs: Math.max(0, roarMs - 450), skipGrowl: true, pitch: 0.55 });
  };

  const toggleListening = () => {
    interactedRef.current = true;
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceStatus(
        'Voice questions are not supported in this browser. Try Chrome on Android or desktop, or type your question below.'
      );
      return;
    }
    stopSpeaking();
    const recognition = new Ctor();
    recognition.lang = voiceLang;
    recognition.interimResults = true;
    recognition.continuous = false;
    finalTranscriptRef.current = '';
    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) finalTranscriptRef.current += result[0].transcript;
        else interim += result[0].transcript;
      }
      setInput((finalTranscriptRef.current + interim).trim());
    };
    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceStatus('Microphone permission was blocked. Allow mic access, or type your question.');
      } else if (event.error !== 'aborted') {
        setVoiceStatus('I could not hear that clearly. Tap the mic and try again, or type your question.');
      }
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      const question = finalTranscriptRef.current.trim();
      finalTranscriptRef.current = '';
      if (question) {
        setVoiceStatus('');
        void sendMessageRef.current(question);
      }
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setVoiceStatus(
        voiceLang === 'ta-IN'
          ? 'Listening in Tamil \u2014 speak your question now\u2026'
          : 'Listening \u2014 speak your question now\u2026'
      );
    } catch {
      setListening(false);
      setVoiceStatus('Voice questions could not start here. Please type your question.');
    }
  };

  const sendMessage = async (
    questionOverride?: string,
    retry?: { session: TutorChatSession }
  ) => {
    const text = (questionOverride ?? input).trim();
    if (!text || sendingRef.current) return;
    interactedRef.current = true;
    stopSpeaking();
    sendingRef.current = true;
    const controller = new AbortController();
    tutorAbortRef.current = controller;
    setSending(true);
    setFailedRetry(null);
    if (!retry) setInput('');

    const uid = user?.uid || 'guest';
    const docId = (retry?.session ?? activeSession)?.docId || selectedDocId || '';
    const linkedDoc = documents.find((d) => d.id === docId);

    const baseSession: TutorChatSession = retry?.session ?? activeSession ?? {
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

    // On Retry the user message is already in the session; don't duplicate it.
    const withUser: TutorChatSession = retry
      ? { ...baseSession, mode, language, hintsFirst, updatedAt: new Date().toISOString() }
      : {
          ...baseSession,
          mode,
          language,
          hintsFirst,
          messages: [
            ...baseSession.messages,
            {
              id: `tm_${Date.now()}_u`,
              role: 'user' as const,
              content: text,
              createdAt: new Date().toISOString(),
            },
          ],
          updatedAt: new Date().toISOString(),
        };
    setActiveId(withUser.id);
    await saveTutorSession(withUser);

    try {
      const relevantChunks = linkedDoc ? rankChunksForQuery(linkedDoc.chunks, text, 4) : [];
      const reply = await requestTutorReply({
        question: text,
        mode,
        language,
        hintsFirst,
        // History excludes the current question (sent separately); on Retry
        // it is the last message of the cleaned session, so drop it there.
        history: (retry &&
        baseSession.messages[baseSession.messages.length - 1]?.role === 'user' &&
        baseSession.messages[baseSession.messages.length - 1]?.content === text
          ? baseSession.messages.slice(0, -1)
          : baseSession.messages
        )
          .slice(-6)
          .map((m) => ({ role: m.role, content: m.content })),
        documentName: linkedDoc?.fileName,
        documentChunks: relevantChunks,
        signal: controller.signal,
      });

      const assistantMsg: ChatMessage = {
        id: `tm_${Date.now()}_a`,
        role: 'assistant',
        content: reply.answer,
        citations: reply.citations.length
          ? reply.citations
          : relevantChunks.map((c) => ({
              fileName: linkedDoc?.fileName || 'Document',
              pageStart: c.pageStart,
              pageEnd: c.pageEnd,
              excerpt: c.text.slice(0, 180),
            })),
        followUps: reply.followUps,
        createdAt: new Date().toISOString(),
      };
      await saveTutorSession({
        ...withUser,
        messages: [...withUser.messages, assistantMsg],
        updatedAt: new Date().toISOString(),
      });
      if (reply.source === 'local_fallback') {
        // Live AI could not answer even after retries: the labelled local
        // answer is shown (never an empty reply) with a Retry button.
        notify(
          language === 'tamil'
            ? 'நேரடி AI இப்போது கிடைக்கவில்லை — உள்ளூர் விடை காட்டப்படுகிறது.'
            : 'Live AI is unreachable right now — showing a local answer. Tap Retry for the full AI reply.',
          'warning'
        );
        setFailedRetry({ question: text, sessionId: withUser.id, messageId: assistantMsg.id });
      }
      setLastAnswer(reply.answer);
      if (soundOnRef.current && interactedRef.current) {
        speakAnswerRef.current(reply.answer);
      }
    } catch (err) {
      const cancelled = (err as { code?: string })?.code === 'CANCELLED';
      const fallbackMsg: ChatMessage = {
        id: `tm_${Date.now()}_err`,
        role: 'assistant',
        content: cancelled
          ? language === 'tamil'
            ? 'நீங்கள் இந்த விடையை நிறுத்திவிட்டீர்கள். மீண்டும் முயற்சிக்க Retry அழுத்தவும்.'
            : 'You stopped this reply. Tap Retry whenever you are ready.'
          : buildLocalTutorFallback(text, language),
        createdAt: new Date().toISOString(),
      };
      if (!cancelled) {
        notify(
          language === 'tamil'
            ? 'நேரடி AI இப்போது கிடைக்கவில்லை — உள்ளூர் விடை காட்டப்படுகிறது.'
            : 'Live AI is unreachable right now — showing a local answer. Tap Retry for the full AI reply.',
          'warning'
        );
      }
      await saveTutorSession({
        ...withUser,
        messages: [...withUser.messages, fallbackMsg],
        updatedAt: new Date().toISOString(),
      });
      if (!cancelled) {
        setLastAnswer(fallbackMsg.content);
        if (soundOnRef.current && interactedRef.current) {
          speakAnswerRef.current(fallbackMsg.content);
        }
      }
      setFailedRetry({ question: text, sessionId: withUser.id, messageId: fallbackMsg.id });
    } finally {
      if (tutorAbortRef.current === controller) tutorAbortRef.current = null;
      sendingRef.current = false;
      setSending(false);
    }
  };

  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;

  const retryFailed = async () => {
    if (!failedRetry || sendingRef.current) return;
    const session = tutorSessions.find((s) => s.id === failedRetry.sessionId) ?? activeSession;
    if (!session) return;
    // Drop the fallback/stopped message, then resend the same question
    // without duplicating the user message.
    const cleaned: TutorChatSession = {
      ...session,
      messages: session.messages.filter((m) => m.id !== failedRetry.messageId),
    };
    await saveTutorSession(cleaned);
    void sendMessage(failedRetry.question, { session: cleaned });
  };

  const handleSaveToNotes = async (msg: ChatMessage) => {
    const now = new Date().toISOString();
    await saveNote({
      id: `note_${Date.now()}`,
      ownerId: user?.uid || 'guest',
      title: activeSession ? `Tutor: ${activeSession.title}` : 'AI Tutor Explanation',
      folder: 'Black Panther',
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
    <div className="space-y-5">
      <TalkingPanther
        speaking={speaking}
        thinking={sending}
        listening={listening}
        soundOn={soundOn}
        canReplay={Boolean(lastAnswer)}
        statusText={
          listening
            ? 'Listening to your question\u2026'
            : sending
              ? language === 'tamil'
                ? 'Black Panther is thinking\u2026'
                : 'Black Panther is thinking about your question\u2026'
              : speaking
                ? 'Black Panther is answering you\u2026'
                : 'Ask by typing or tap the mic \u2014 I will answer aloud.'
        }
        speechPulseRef={speechPulseRef}
        onToggleSound={toggleSound}
        onStopSpeaking={stopSpeaking}
        onReplay={replayLastAnswer}
        onPantherTap={handlePantherTap}
      />
      {voiceStatus && (
        <p
          role="status"
          className="rounded-2xl border border-cyan-300/50 bg-cyan-50 px-4 py-2.5 text-xs font-semibold text-cyan-900 dark:border-cyan-400/30 dark:bg-cyan-950/40 dark:text-cyan-100"
        >
          {voiceStatus}
        </p>
      )}
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[68dvh]">
      {/* Left History Sidebar */}
      <aside className="card-theme card-3d lg:col-span-4 xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold theme-heading">
            Black Panther Chats
          </h2>
          <button
            type="button"
            onClick={startNewChat}
            className="inline-flex items-center gap-1 rounded-xl btn-theme px-3 py-1.5 text-xs font-semibold text-white"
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
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 text-sm text-slate-900 dark:text-slate-100"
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
                    ? 'bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] text-slate-900 dark:text-white'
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
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg opacity-60 hover:opacity-100 text-slate-400 hover:text-[#E63946]"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="card-theme lg:col-span-8 xl:col-span-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
        {/* Controls Toolbar */}
        <div className="border-b border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {TUTOR_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`min-h-[44px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                  mode === m.id
                    ? 'btn-theme text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-[color:var(--accent-soft)]'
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
              className="min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-sm text-slate-800 dark:text-slate-100"
            >
              <option value="english">English</option>
              <option value="tamil">தமிழ் (Tamil)</option>
              <option value="simple_english">Simple English</option>
            </select>

            <div
              className="flex overflow-hidden rounded-lg border border-slate-300 dark:border-slate-700"
              role="group"
              aria-label="Voice question language"
            >
              {(
                [
                  { id: 'en-IN', label: 'EN Voice' },
                  { id: 'ta-IN', label: '\u0BA4\u0BAE\u0BBF\u0BB4\u0BCD Voice' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setVoiceLang(option.id)}
                  aria-pressed={voiceLang === option.id}
                  className={`min-h-[44px] px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    voiceLang === option.id
                      ? 'btn-theme text-white'
                      : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={soundOn}
              aria-label={soundOn ? 'Mute spoken answers' : 'Speak answers aloud'}
              className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                soundOn
                  ? 'border-cyan-400 bg-cyan-50 dark:bg-cyan-950/30 text-cyan-800 dark:text-cyan-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {soundOn ? (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {soundOn ? 'Voice Answers On' : 'Voice Answers Off'}
            </button>

            <button
              type="button"
              onClick={() => setHintsFirst((h) => !h)}
              className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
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
                className="min-h-[44px] max-w-[170px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-sm text-slate-800 dark:text-slate-100"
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
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5 min-h-[260px] max-h-[52dvh] lg:max-h-[44dvh]">
          {(!activeSession || activeSession.messages.length === 0) ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-8 space-y-4">
              <PantherRobotMascot className="h-28 w-28" />
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Ask Black Panther, your AI tutor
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
                    className="rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 bg-[color:var(--accent-soft)] dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:border-[color:var(--accent)] transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeSession.messages.map((msg) => (
              <div key={msg.id} className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.role === 'assistant' && (
                  <span className="mt-1 shrink-0" title="Black Panther">
                    <PantherRobotMascot className="h-11 w-11" />
                  </span>
                )}
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm ${
                    msg.role === 'user'
                      ? 'btn-theme text-white'
                      : 'border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {msg.role === 'assistant' ? (
                    <div className="space-y-3">
                      <p className="font-display text-xs font-bold theme-accent-text">Black Panther</p>
                      <FormattedProse content={msg.content} />
                      {msg.citations && msg.citations.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap gap-1.5">
                          {msg.citations.map((c, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 rounded-lg bg-[color:var(--accent-soft)] dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium theme-accent-text"
                            >
                              <FileText className="w-3 h-3" aria-hidden="true" />
                              {c.fileName} p.{c.pageStart}
                              {c.pageEnd > c.pageStart ? `–${c.pageEnd}` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                      {failedRetry?.messageId === msg.id && !sending && (
                        <button
                          type="button"
                          onClick={() => void retryFailed()}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl btn-theme px-4 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          {language === 'tamil' ? 'மீண்டும் முயற்சி (Retry)' : 'Retry — ask Black Panther again'}
                        </button>
                      )}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {speaking ? (
                          <button
                            type="button"
                            onClick={stopSpeaking}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                          >
                            <Square className="w-3.5 h-3.5" aria-hidden="true" />
                            Stop Voice
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              interactedRef.current = true;
                              setLastAnswer(msg.content);
                              speakAnswer(msg.content);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold theme-accent-text hover:underline cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Listen
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSaveToNotes(msg)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold theme-accent-text hover:underline cursor-pointer"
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
                          className="inline-flex items-center gap-1 text-[11px] font-semibold theme-accent-text hover:underline cursor-pointer"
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
                          className="inline-flex items-center gap-1 text-[11px] font-semibold theme-accent-text hover:underline cursor-pointer"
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
                              className="rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-300 hover:border-[color:var(--accent)]"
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
            <div className="flex gap-2.5 justify-start" role="status" aria-live="polite">
              <span className="mt-1 shrink-0" title="Black Panther">
                <PantherRobotMascot className="h-11 w-11" />
              </span>
              <div className="max-w-[88%] rounded-2xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] px-4 py-3 text-sm text-slate-900 dark:text-slate-100">
                <p className="font-display text-xs font-bold theme-accent-text">Black Panther</p>
                <p className="mt-1 flex items-center gap-2 text-xs font-medium">
                  {language === 'tamil' ? 'பிளாக் பாந்தர் யோசிக்கிறார்' : 'Black Panther is thinking'}
                  <span className="inline-flex gap-1" aria-hidden="true">
                    <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce" />
                    <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce [animation-delay:300ms]" />
                  </span>
                </p>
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
          className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] lg:bottom-4 z-30 rounded-2xl border border-slate-200 bg-white/97 p-3.5 shadow-[0_-8px_30px_rgba(15,23,42,0.18)] backdrop-blur dark:border-slate-700 dark:bg-slate-900/97 flex items-end gap-2.5"
        >
          <button
            type="button"
            onClick={toggleListening}
            aria-pressed={listening}
            aria-label={
              listening
                ? 'Stop listening'
                : `Ask Black Panther by voice (${voiceLang === 'ta-IN' ? 'Tamil' : 'English'})`
            }
            title={listening ? 'Tap to stop listening' : 'Ask by voice'}
            className={`min-h-[44px] min-w-[44px] inline-flex shrink-0 items-center justify-center rounded-xl text-white shadow-md transition-all cursor-pointer ${
              listening
                ? 'animate-pulse bg-red-600 ring-4 ring-red-300/60'
                : 'bg-gradient-to-br from-cyan-500 to-blue-700 hover:-translate-y-0.5'
            }`}
          >
            <Mic className="w-5 h-5" aria-hidden="true" />
          </button>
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
            placeholder="Black Panther kitta question kelunga… (Ask a question)" aria-label="Ask Black Panther a question"
            className="flex-1 min-h-[44px] max-h-32 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)] resize-none"
          />
          {sending ? (
            <button
              type="button"
              onClick={stopStreaming}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#E63946] px-4 text-xs font-semibold text-white hover:opacity-90 shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl btn-theme px-4 text-xs font-semibold text-white disabled:opacity-50 shrink-0 cursor-pointer"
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
    </div>
  );
};
