/**
 * Answer-key flow state machine + local extraction fallback
 * (AI StudyMate v17, part C).
 *
 * The teacher flow is an explicit state machine so it can never get stuck:
 *
 *   input ──extract──▶ extracting ──ok──▶ review ──confirm──▶ confirm_prompt
 *     ▲                    │                                  │ confirm
 *     │                    └──fail──▶ input (with error)      ▼
 *     │                                                  ready_to_submit
 *     └──────────── edit questions / key text ◀───────────────┤ submit
 *                                                             ▼
 *   success ◀──ok── submitting ──fail──▶ ready_to_submit (retry, with error)
 *
 * Every failure lands on a stage with a clickable next step (fix the text,
 * add questions manually, go back and edit, or retry the submit).
 *
 * `parseAnswerKeyTextLocally` is the no-AI fallback: when the AI parse is
 * unavailable or returns nothing, the pasted/uploaded key text is split into
 * draft questions locally so the teacher can still review, confirm and
 * submit instead of hitting a dead end.
 */
import type { AnswerKeyQuestion } from '../types';

export type AnswerKeyStage =
  | 'input'
  | 'extracting'
  | 'review'
  | 'confirm_prompt'
  | 'ready_to_submit'
  | 'submitting'
  | 'success';

export interface AnswerKeyFlowState {
  stage: AnswerKeyStage;
  /** User-readable problem on the current stage, or null. */
  error: string | null;
  /** How the current draft was produced (shown as a small note). */
  source: 'ai' | 'local' | 'manual' | 'saved' | null;
  /** Version/total of the last successful submit, for the success panel. */
  submittedVersion: number | null;
  submittedTotalMarks: number | null;
}

export const initialAnswerKeyFlow: AnswerKeyFlowState = {
  stage: 'input',
  error: null,
  source: null,
  submittedVersion: null,
  submittedTotalMarks: null,
};

export type AnswerKeyFlowEvent =
  | { type: 'KEY_PROVIDED' }
  | { type: 'EXTRACT_START' }
  | { type: 'EXTRACT_SUCCESS'; source: 'ai' | 'local' }
  | { type: 'EXTRACT_FAILURE'; error: string }
  | { type: 'ADD_MANUAL_QUESTION' }
  | { type: 'EDIT_QUESTIONS' }
  | { type: 'EDIT_KEY_TEXT' }
  | { type: 'REQUEST_CONFIRM' }
  | { type: 'CONFIRM' }
  | { type: 'CANCEL_CONFIRM' }
  | { type: 'SUBMIT_START' }
  | { type: 'SUBMIT_SUCCESS'; version: number; totalMarks: number }
  | { type: 'SUBMIT_FAILURE'; error: string }
  | { type: 'LOAD_SAVED'; confirmed: boolean; hasQuestions: boolean; version?: number; totalMarks?: number }
  | { type: 'RESET' };

export function answerKeyFlowReducer(
  state: AnswerKeyFlowState,
  event: AnswerKeyFlowEvent
): AnswerKeyFlowState {
  switch (event.type) {
    case 'KEY_PROVIDED':
      // New key text/PDF arrived: back to input, ready to extract.
      return { ...initialAnswerKeyFlow, stage: 'input' };
    case 'EXTRACT_START':
      return { ...state, stage: 'extracting', error: null };
    case 'EXTRACT_SUCCESS':
      return { ...state, stage: 'review', error: null, source: event.source };
    case 'EXTRACT_FAILURE':
      // Never stuck: back to input with the reason + manual option visible.
      return { ...state, stage: 'input', error: event.error, source: null };
    case 'ADD_MANUAL_QUESTION':
      return { ...state, stage: 'review', error: null, source: state.source ?? 'manual' };
    case 'EDIT_QUESTIONS':
      // Editing after confirm/success re-opens review; a fresh confirm is
      // required before the next submit.
      if (state.stage === 'review' || state.stage === 'extracting') {
        return { ...state, error: null };
      }
      return { ...state, stage: 'review', error: null, submittedVersion: null, submittedTotalMarks: null };
    case 'EDIT_KEY_TEXT':
      // Editing the source text never strands an existing draft: it returns
      // to review (confirm stays reachable) and needs a fresh confirm.
      if (state.stage === 'input' || state.stage === 'extracting') {
        return { ...state, error: null };
      }
      return {
        ...state,
        stage: 'review',
        error: null,
        submittedVersion: null,
        submittedTotalMarks: null,
      };
    case 'REQUEST_CONFIRM':
      return state.stage === 'review'
        ? { ...state, stage: 'confirm_prompt', error: null }
        : state;
    case 'CONFIRM':
      return state.stage === 'confirm_prompt'
        ? { ...state, stage: 'ready_to_submit', error: null }
        : state;
    case 'CANCEL_CONFIRM':
      return state.stage === 'confirm_prompt'
        ? { ...state, stage: 'review', error: null }
        : state;
    case 'SUBMIT_START':
      return state.stage === 'ready_to_submit'
        ? { ...state, stage: 'submitting', error: null }
        : state;
    case 'SUBMIT_SUCCESS':
      return {
        ...state,
        stage: 'success',
        error: null,
        submittedVersion: event.version,
        submittedTotalMarks: event.totalMarks,
      };
    case 'SUBMIT_FAILURE':
      // Retryable: stay on the submit step with the error shown.
      return { ...state, stage: 'ready_to_submit', error: event.error };
    case 'LOAD_SAVED':
      if (!event.hasQuestions) return { ...initialAnswerKeyFlow };
      if (event.confirmed) {
        return {
          stage: 'success',
          error: null,
          source: 'saved',
          submittedVersion: event.version ?? null,
          submittedTotalMarks: event.totalMarks ?? null,
        };
      }
      return { ...initialAnswerKeyFlow, stage: 'review', source: 'saved' };
    case 'RESET':
      return { ...initialAnswerKeyFlow };
    default:
      return state;
  }
}

/** Stepper position (1..5) for the progress UI. */
export function answerKeyStepNumber(stage: AnswerKeyStage): number {
  switch (stage) {
    case 'input':
      return 1;
    case 'extracting':
      return 2;
    case 'review':
      return 3;
    case 'confirm_prompt':
    case 'ready_to_submit':
    case 'submitting':
      return 4;
    case 'success':
      return 5;
  }
}

export interface AnswerKeyValidation {
  ok: boolean;
  problems: string[];
}

/**
 * A key can be confirmed/submitted only with at least one question and an
 * official expected answer + positive marks on every question. Drafts may
 * be saved without this; the confirm prompt lists the problems to fix.
 */
export function validateAnswerKeyQuestions(
  questions: AnswerKeyQuestion[]
): AnswerKeyValidation {
  const problems: string[] = [];
  if (questions.length === 0) {
    problems.push('Add at least one question (extract from the key or add manually).');
    return { ok: false, problems };
  }
  questions.forEach((q, idx) => {
    if (!q.expectedAnswer?.trim()) {
      problems.push(`Q${idx + 1} has no official expected answer yet.`);
    }
    if (!(Number(q.maxMarks) > 0)) {
      problems.push(`Q${idx + 1} needs marks greater than 0.`);
    }
  });
  return { ok: problems.length === 0, problems };
}

/* ------------------------------------------------------------------ */
/* Local extraction fallback (no AI needed)                            */
/* ------------------------------------------------------------------ */

const QUESTION_START =
  /^\s*(?:q(?:uestion)?\s*)?(\d{1,3})\s*[.)\]:-]\s*(.*)$/i;
const MARKS_PATTERN = /[\[(]\s*(\d+(?:\.\d+)?)\s*(?:marks?|m)\s*[\])]/i;
const ANSWER_LABEL = /^(?:ans(?:wer)?|solution|expected answer|key)\s*[:\-–]\s*(.*)$/i;

function cleanLine(line: string): string {
  return line.replace(/\s+/g, ' ').trim();
}

function extractMarks(text: string): number | null {
  const match = text.match(MARKS_PATTERN);
  if (!match) return null;
  const marks = Number(match[1]);
  return Number.isFinite(marks) && marks > 0 ? marks : null;
}

/**
 * Split raw answer-key text into draft questions.
 *
 * Understands the common teacher formats:
 *   "1. Photosynthesis is … (2 marks)"
 *   "Q2) Answer: 42"
 *   "3. What is …? — Answer: …"
 * Continuation lines are appended to the current answer. When no numbered
 * items exist, each non-empty paragraph/line becomes one question so the
 * flow still produces an editable draft. Returns [] only for empty text.
 */
export function parseAnswerKeyTextLocally(rawText: string): AnswerKeyQuestion[] {
  const text = (rawText ?? '').replace(/\r\n?/g, '\n').trim();
  if (text.length < 3) return [];

  const lines = text.split('\n');
  const drafts: Array<{ prompt: string; answer: string; marks: number | null }> = [];
  let current: { prompt: string; answer: string; marks: number | null } | null = null;

  const pushCurrent = () => {
    if (current && (current.prompt || current.answer)) drafts.push(current);
    current = null;
  };

  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    const start = line.match(QUESTION_START);
    // A numbered line starts a new question only when it is the next number
    // in sequence (or the first) — avoids splitting on stray "2024." lines.
    const expectedNext = drafts.length + (current ? 1 : 0) + 1;
    if (start && (Number(start[1]) === expectedNext || drafts.length === 0 && !current)) {
      pushCurrent();
      let rest = start[2].trim();
      const marks = extractMarks(rest);
      rest = rest.replace(MARKS_PATTERN, '').trim();
      // "2. Answer: 42" — strip a leading answer label.
      const leadingAnswer = rest.match(ANSWER_LABEL);
      if (leadingAnswer) rest = leadingAnswer[1].trim();
      // "Question …? Answer: …" on one line.
      const inlineAnswer = rest.split(/\s+(?:ans(?:wer)?|solution)\s*[:\-–]\s*/i);
      if (inlineAnswer.length > 1) {
        current = {
          prompt: inlineAnswer[0].trim(),
          answer: inlineAnswer.slice(1).join(' ').trim(),
          marks,
        };
      } else if (rest.includes('?')) {
        const [promptPart, ...answerParts] = rest.split('?');
        current = {
          prompt: `${promptPart.trim()}?`,
          answer: answerParts.join('?').replace(/^[\s:\-–]+/, '').trim(),
          marks,
        };
      } else {
        // Plain key line: the whole line is the official answer.
        current = { prompt: '', answer: rest, marks };
      }
      continue;
    }
    const answerLabel = line.match(ANSWER_LABEL);
    if (answerLabel && current) {
      current.answer = [current.answer, answerLabel[1].trim()].filter(Boolean).join(' ');
      continue;
    }
    if (current) {
      // Continuation of the current answer (wrapped PDF lines etc.).
      const marks = extractMarks(line);
      if (marks && !current.marks) current.marks = marks;
      current.answer = [current.answer, line.replace(MARKS_PATTERN, '').trim()]
        .filter(Boolean)
        .join(' ');
    }
  }
  pushCurrent();

  const usable = drafts.filter((d) => d.answer || d.prompt).slice(0, 100);
  if (usable.length > 0) {
    return usable.map((d, idx) => ({
      id: `q_local_${idx + 1}`,
      number: idx + 1,
      type: 'short_answer' as const,
      prompt: d.prompt || `Question ${idx + 1}`,
      maxMarks: d.marks ?? 2,
      expectedAnswer: d.answer,
      markingCriteria: '',
      partialMarkRules: '',
      explanation: '',
    }));
  }

  // No numbered items: one draft question per non-empty line/paragraph.
  const chunks = text
    .split(/\n\s*\n|\n/)
    .map(cleanLine)
    .filter((chunk) => chunk.length >= 3)
    .slice(0, 100);
  return chunks.map((chunk, idx) => {
    const marks = extractMarks(chunk);
    const answer = chunk.replace(MARKS_PATTERN, '').trim();
    return {
      id: `q_local_${idx + 1}`,
      number: idx + 1,
      type: 'short_answer' as const,
      prompt: `Question ${idx + 1}`,
      maxMarks: marks ?? 2,
      expectedAnswer: answer,
      markingCriteria: '',
      partialMarkRules: '',
      explanation: '',
    };
  });
}
