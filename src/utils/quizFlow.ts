import type { QuizQuestion } from '../types';

export type QuizAnswer = string | Record<string, string> | undefined;

/**
 * Submit-gated quiz flow (v11): selecting/typing an answer never advances.
 * A question can be submitted only with a complete answer, and the learner
 * can move to the next question only after submitting the current one.
 */
export function hasCompleteAnswer(
  question: Pick<QuizQuestion, 'type' | 'matchPairs'>,
  answer: QuizAnswer,
): boolean {
  if (question.type === 'match') {
    if (!question.matchPairs || question.matchPairs.length === 0) return false;
    if (!answer || typeof answer !== 'object') return false;
    return question.matchPairs.every((pair) => Boolean(answer[pair.left]?.trim()));
  }
  return typeof answer === 'string' && answer.trim().length > 0;
}

export function canSubmitAnswer(
  question: Pick<QuizQuestion, 'type' | 'matchPairs'>,
  answer: QuizAnswer,
  submitted: boolean,
): boolean {
  return !submitted && hasCompleteAnswer(question, answer);
}

/** Next / See Results is unlocked only once the current answer is submitted. */
export function canAdvance(submitted: boolean): boolean {
  return submitted;
}
