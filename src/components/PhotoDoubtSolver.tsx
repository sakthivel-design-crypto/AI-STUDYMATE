import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  RotateCcw,
  ScanSearch,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AiServiceError, requestOcrForPage, requestTutorReply } from '../services/aiClient';
import { FormattedProse } from './FormattedProse';
import {
  buildTutorQuestion,
  cleanExtractedText,
  friendlyAiError,
  isUsableExtractedText,
  ocrMimeForType,
  stripDataUrlPrefix,
  stripMarkdownForSpeech,
  validatePhotoFile,
  type OcrMimeType,
} from '../utils/photoDoubt';
import type { LanguageOption } from '../types';

/**
 * Photo Doubt Solver (AI StudyMate v8, piece C).
 *
 * Flow, using only existing endpoints (via src/services/aiClient.ts):
 *   photo -> downscale to JPEG -> POST /api/ai/ocr {pageNumber, mimeType, imageBase64}
 *         -> extracted question text (editable)
 *         -> POST /api/ai/tutor {question, mode:'step_by_step', language, hintsFirst:false, history:[]}
 *         -> step-by-step answer with copy + speak (speechSynthesis).
 * Errors (offline / no API key / quota / timeout / unreadable photo) show a
 * friendly message with Retry; the photo is kept so retry needs no re-pick.
 * If OCR succeeded but the tutor call failed, Retry re-runs only the tutor.
 */

type Stage = 'idle' | 'reading' | 'solving' | 'done' | 'error';

const MAX_IMAGE_EDGE = 1600;

/** Downscale + re-encode to JPEG so phone photos fit the OCR payload cap. */
async function fileToOcrPayload(file: File): Promise<{ base64: string; mimeType: OcrMimeType }> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas context');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return { base64: stripDataUrlPrefix(canvas.toDataURL('image/jpeg', 0.85)), mimeType: 'image/jpeg' };
  } catch {
    // Fallback: send the original bytes when the format is OCR-supported.
    const mimeType = ocrMimeForType(file.type);
    if (!mimeType) throw new Error('unsupported image format');
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('could not read file'));
      reader.readAsDataURL(file);
    });
    return { base64: stripDataUrlPrefix(dataUrl), mimeType };
  }
}

const PhotoDoubtSolver: React.FC = () => {
  const { preferredLanguage, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>('idle');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [extracted, setExtracted] = useState('');
  const [answer, setAnswer] = useState('');
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [language, setLanguage] = useState<LanguageOption>(
    preferredLanguage === 'tamil' ? 'tamil' : 'english'
  );

  const fileRef = useRef<File | null>(null);
  const extractedRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const runIdRef = useRef(0);

  const busy = stage === 'reading' || stage === 'solving';

  const stopSpeaking = useCallback(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // speech unavailable — nothing to stop
    }
    setSpeaking(false);
  }, []);

  const reset = useCallback(() => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    stopSpeaking();
    setStage('idle');
    setExtracted('');
    extractedRef.current = '';
    setAnswer('');
    setFollowUps([]);
    setErrorMessage('');
    setCopied(false);
  }, [stopSpeaking]);

  const close = useCallback(() => {
    abortRef.current?.abort();
    stopSpeaking();
    setOpen(false);
  }, [stopSpeaking]);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    // previewUrl intentionally read once on unmount via closure of last render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const solveWithTutor = useCallback(
    async (questionText: string, runId: number, lang: LanguageOption = language) => {
      setStage('solving');
      const controller = new AbortController();
      abortRef.current = controller;
      const reply = await requestTutorReply({
        question: buildTutorQuestion(questionText),
        mode: 'step_by_step',
        language: lang,
        hintsFirst: false,
        history: [],
        signal: controller.signal,
      });
      if (runIdRef.current !== runId) return;
      setAnswer(reply.answer);
      setFollowUps(reply.followUps);
      setStage('done');
    },
    [language]
  );

  const solvePhoto = useCallback(async () => {
    const file = fileRef.current;
    if (!file) return;
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    setErrorMessage('');
    setAnswer('');
    setFollowUps([]);
    try {
      let questionText = extractedRef.current;
      if (!questionText) {
        setStage('reading');
        const { base64, mimeType } = await fileToOcrPayload(file);
        if (runIdRef.current !== runId) return;
        const rawText = await requestOcrForPage(1, base64, mimeType);
        if (runIdRef.current !== runId) return;
        questionText = cleanExtractedText(rawText);
        if (!isUsableExtractedText(questionText)) {
          throw new AiServiceError(
            'No readable question found in this photo.',
            'EMPTY_OUTPUT',
            502
          );
        }
        extractedRef.current = questionText;
        setExtracted(questionText);
      }
      await solveWithTutor(questionText, runId);
    } catch (err) {
      if (runIdRef.current !== runId) return;
      if (err instanceof AiServiceError && err.code === 'CANCELLED') {
        setStage(extractedRef.current ? 'done' : 'idle');
        return;
      }
      setErrorMessage(friendlyAiError(err));
      setStage('error');
    }
  }, [solveWithTutor]);

  const handlePick = (file: File | undefined) => {
    if (!file) return;
    const validationError = validatePhotoFile(file);
    setOpen(true);
    if (validationError) {
      reset();
      fileRef.current = null;
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setFileName(file.name);
      setErrorMessage(validationError);
      setStage('error');
      return;
    }
    reset();
    fileRef.current = file;
    setFileName(file.name);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    // Solve straight away — one tap from photo to answer.
    window.setTimeout(() => void solvePhoto(), 0);
  };

  const handleSolveEdited = async () => {
    const edited = cleanExtractedText(extracted);
    if (!isUsableExtractedText(edited)) {
      setErrorMessage('Please type the question first, then tap Solve.');
      setStage('error');
      return;
    }
    extractedRef.current = edited;
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    setErrorMessage('');
    try {
      await solveWithTutor(edited, runId);
    } catch (err) {
      if (runIdRef.current !== runId) return;
      setErrorMessage(friendlyAiError(err));
      setStage('error');
    }
  };

  const handleCopy = async () => {
    const text = [extracted && `Question:\n${extracted}`, answer && `Answer:\n${answer}`]
      .filter(Boolean)
      .join('\n\n');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    setCopied(true);
    notify('Answer copied', 'success');
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSpeak = () => {
    if (speaking) {
      stopSpeaking();
      return;
    }
    if (!('speechSynthesis' in window)) {
      notify('Voice playback is not supported in this browser', 'warning');
      return;
    }
    const text = stripMarkdownForSpeech(answer);
    if (!text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 4000));
    utterance.lang = language === 'tamil' || /[\u0B80-\u0BFF]/.test(text) ? 'ta-IN' : 'en-IN';
    utterance.rate = 0.95;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const pickFrom = (which: 'camera' | 'upload') => {
    (which === 'camera' ? cameraInputRef : uploadInputRef).current?.click();
  };

  return (
    <>
      {/* ------------------------------------------------ Entry card */}
      <article className="landing-glass-card card-3d relative overflow-hidden rounded-3xl border border-white/40 p-4 shadow-md dark:border-white/10 sm:rounded-[1.75rem] sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-40 w-40 rounded-full bg-[radial-gradient(circle_at_32%_28%,rgba(255,255,255,0.7),rgba(13,148,136,0.45)_55%,transparent_72%)]"
        />
        <div className="relative">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg [transform:perspective(400px)_rotateX(10deg)_rotateY(-12deg)]"
              style={{
                backgroundImage:
                  'radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, #2dd4bf, #0f766e)',
              }}
            >
              <ScanSearch className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                New · Photo Doubt Solver
              </p>
              <h2 className="font-display mt-0.5 text-lg font-extrabold leading-tight text-slate-900 dark:text-white sm:text-xl">
                Snap a question, get the steps
              </h2>
              <p className="mt-1 text-sm leading-snug text-slate-500 dark:text-slate-400">
                Photo edukku — textbook, notebook or exam paper. Black Panther reads it and
                explains the answer step by step.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => pickFrom('camera')}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Take photo
            </button>
            <button
              type="button"
              onClick={() => pickFrom('upload')}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border border-teal-600/40 bg-white/70 px-4 py-2.5 text-sm font-bold text-teal-700 transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 dark:bg-white/10 dark:text-teal-200"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              Upload photo
            </button>
          </div>
        </div>
      </article>

      {/* Hidden pickers: camera capture vs gallery/files */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-label="Take a photo of your question"
        onChange={(event) => {
          handlePick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label="Upload a photo of your question"
        onChange={(event) => {
          handlePick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {/* ------------------------------------------------ Solver modal */}
      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Photo Doubt Solver"
          onClick={close}
        >
          <div
            className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl dark:bg-slate-900 sm:rounded-3xl sm:p-6 motion-safe:animate-[badge-pop_0.3s_ease-out]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white sm:text-xl">
                  Photo Doubt Solver
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {fileName ? fileName : 'Your question photo'}
                </p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={close}
                aria-label="Close Photo Doubt Solver"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 dark:bg-white/10 dark:text-slate-200"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Language toggle */}
            <div className="mt-3 flex items-center gap-2" role="group" aria-label="Answer language">
              {(
                [
                  { value: 'english', label: 'English' },
                  { value: 'tamil', label: 'தமிழ்' },
                ] as Array<{ value: LanguageOption; label: string }>
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={language === option.value}
                  onClick={() => { setLanguage(option.value); if (option.value !== language && extractedRef.current && (answer || stage === 'done')) { const runId = runIdRef.current + 1; runIdRef.current = runId; setErrorMessage(''); void solveWithTutor(extractedRef.current, runId, option.value).catch((err: unknown) => { if (runIdRef.current !== runId) return; setErrorMessage(friendlyAiError(err)); setStage('error'); }); } }}
                  className={`min-h-9 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-extrabold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                    language === option.value
                      ? 'bg-teal-600 text-white shadow'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300'
                  }`}
                >
                  {option.label}
                </button>
              ))}
              <span className="text-xs text-slate-400">answer language</span>
            </div>

            {previewUrl && (
              <img
                src={previewUrl}
                alt="Your question photo"
                className="mt-4 max-h-64 w-full rounded-2xl border border-slate-200 object-contain dark:border-white/10"
              />
            )}

            {busy && (
              <div
                className="mt-4 flex items-center gap-3 rounded-2xl bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-800 dark:bg-teal-500/10 dark:text-teal-200"
                role="status"
                aria-live="polite"
              >
                <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden="true" />
                {stage === 'reading'
                  ? 'Reading your photo…'
                  : 'Black Panther is solving it step by step…'}
              </div>
            )}

            {stage === 'error' && (
              <div
                className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-200"
                role="alert"
              >
                <p className="font-semibold">{errorMessage}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {fileRef.current && (
                    <button
                      type="button"
                      onClick={() => void solvePhoto()}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Retry
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => pickFrom('camera')}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-rose-300 bg-white/70 px-4 py-2 text-sm font-bold text-rose-700 transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 dark:bg-white/10 dark:text-rose-200"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    New photo
                  </button>
                </div>
              </div>
            )}

            {(extracted || stage === 'solving' || stage === 'done') && (
              <div className="mt-4">
                <label
                  htmlFor="photo-doubt-question"
                  className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                >
                  Question read from your photo — edit if needed
                </label>
                <textarea
                  id="photo-doubt-question"
                  value={extracted}
                  onChange={(event) => setExtracted(event.target.value)}
                  rows={Math.min(6, Math.max(2, extracted.split('\n').length))}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSolveEdited()}
                  className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] lg:bottom-4 z-30 mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white shadow-lg transition hover:bg-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Solve this question
                </button>
              </div>
            )}

            {answer && (
              <section aria-label="Step-by-step answer" className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                    Step-by-step answer
                  </h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 dark:bg-white/10 dark:text-slate-200"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSpeak}
                      aria-pressed={speaking}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 dark:bg-white/10 dark:text-slate-200"
                    >
                      {speaking ? (
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {speaking ? 'Stop' : 'Listen'}
                    </button>
                  </div>
                </div>
                <div className="mt-2 rounded-2xl border border-teal-100 bg-teal-50/60 px-4 py-3 dark:border-teal-500/20 dark:bg-teal-500/5">
                  <FormattedProse content={answer} />
                </div>
                {followUps.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {followUps.map((followUp) => (
                      <button
                        key={followUp}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const runId = runIdRef.current + 1;
                          runIdRef.current = runId;
                          void solveWithTutor(`${extractedRef.current}\n\nFollow-up: ${followUp}`, runId).catch((err: unknown) => {
                            if (runIdRef.current !== runId) return;
                            setErrorMessage(friendlyAiError(err));
                            setStage('error');
                          });
                        }}
                        className="cursor-pointer rounded-full border border-teal-600/30 bg-white/70 px-3 py-1.5 text-xs font-bold text-teal-700 transition hover:bg-teal-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:opacity-50 dark:bg-white/10 dark:text-teal-200"
                      >
                        {followUp}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={() => pickFrom('camera')}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Another photo
              </button>
              <button
                type="button"
                onClick={() => pickFrom('upload')}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                Upload instead
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default PhotoDoubtSolver;
