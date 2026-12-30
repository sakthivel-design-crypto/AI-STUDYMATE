import type {
  AnswerKeyQuestion,
  Assignment,
  AssignmentSubmission,
  FlashcardItem,
  QuestionEvaluationItem,
  SubmissionStatus,
} from '../types';

function normalizeAnswerText(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,;:!?]+$/, '');
}

/**
 * Evaluates objective question types (MCQ, True/False, Fill in the Blank, Numerical)
 * deterministically without calling an LLM. Returns null for subjective types that need
 * rubric-grounded AI or teacher grading.
 */
export function evaluateObjectiveAnswer(
  question: AnswerKeyQuestion,
  studentAnswerRaw: string
): QuestionEvaluationItem | null {
  const studentAnswer = studentAnswerRaw.trim();
  const base = {
    questionId: question.id,
    number: question.number,
    type: question.type,
    studentAnswer,
    expectedAnswer: question.expectedAnswer,
    maxMarks: question.maxMarks,
  };

  if (question.type === 'short_answer' || question.type === 'long_answer') {
    return null;
  }

  if (!studentAnswer) {
    return {
      ...base,
      awardedMarks: 0,
      method: question.type === 'numerical' ? 'numerical' : 'exact',
      confidence: 1,
      needsReview: false,
      feedback: 'No answer submitted.',
      missingPoints: ['Answer was left blank.'],
    };
  }

  if (question.type === 'numerical') {
    const parseNum = (s: string) => {
      const cleaned = s.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
      return cleaned ? Number(cleaned[0]) : Number.NaN;
    };
    const studentNum = parseNum(studentAnswer);
    const expectedNum = parseNum(question.expectedAnswer);
    const tol = typeof question.numericTolerance === 'number' ? Math.max(0, question.numericTolerance) : 0.01;
    if (Number.isNaN(studentNum) || Number.isNaN(expectedNum)) {
      return {
        ...base,
        awardedMarks: 0,
        method: 'numerical',
        confidence: 0.4,
        needsReview: true,
        feedback: 'Could not parse a numeric value — flagged for teacher review.',
        missingPoints: [`Expected numerical value near ${question.expectedAnswer}.`],
      };
    }
    const diff = Math.abs(studentNum - expectedNum);
    const isCorrect = diff <= tol;
    return {
      ...base,
      awardedMarks: isCorrect ? question.maxMarks : 0,
      method: 'numerical',
      confidence: 1,
      needsReview: false,
      feedback: isCorrect
        ? `Correct numerical answer (${studentNum}, tolerance ±${tol}).`
        : `Incorrect. Submitted ${studentNum}, expected ${expectedNum} (±${tol}).${question.explanation ? ` ${question.explanation}` : ''}`,
      missingPoints: isCorrect ? [] : [`Expected ${expectedNum} (±${tol}).`],
    };
  }

  // Exact match (MCQ, True/False, Fill Blank) with optional acceptedVariants
  const normStudent = normalizeAnswerText(studentAnswer);
  const candidates = [question.expectedAnswer, ...(question.acceptedVariants ?? [])]
    .map(normalizeAnswerText)
    .filter(Boolean);

  const isExact = candidates.includes(normStudent);
  return {
    ...base,
    awardedMarks: isExact ? question.maxMarks : 0,
    method: 'exact',
    confidence: 1,
    needsReview: false,
    feedback: isExact
      ? 'Exact match with official answer key.'
      : `Does not match the expected answer "${question.expectedAnswer}".${question.explanation ? ` ${question.explanation}` : ''}`,
    missingPoints: isExact ? [] : [`Expected: ${question.expectedAnswer}`],
  };
}

/**
 * Resolves the student-facing assignment status from the 8 canonical platform statuses.
 */
export function resolveSubmissionStatus(
  assignment: Assignment,
  submission?: AssignmentSubmission | null,
  hasReleasedEval = false,
  nowMs = Date.now()
): SubmissionStatus {
  if (hasReleasedEval || submission?.status === 'evaluated') return 'evaluated';
  if (submission?.status === 'returned') return 'returned';
  if (submission?.status === 'under_review') return 'under_review';
  if (submission?.status === 'submitted') return 'submitted';
  if (submission?.status === 'in_progress') return 'in_progress';

  const availMs = assignment.availableFrom ? Date.parse(assignment.availableFrom) : 0;
  if (availMs && nowMs < availMs) return 'upcoming';

  const dueMs = Date.parse(assignment.dueDate);
  if (assignment.status === 'closed' || (dueMs && nowMs > dueMs)) return 'overdue';

  return 'available';
}

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

/**
 * SM-2 inspired spaced repetition scheduler for flashcards.
 */
export function computeNextReview(
  card: FlashcardItem,
  rating: ReviewRating,
  now = new Date()
): FlashcardItem {
  const prevEase = card.easeFactor ?? 2.5;
  const prevInterval = card.intervalDays ?? 0;
  const prevReps = card.repetitions ?? 0;

  let intervalDays = 1;
  let easeFactor = prevEase;
  let repetitions = prevReps;
  let status: FlashcardItem['status'] = 'revision';

  if (rating === 'again') {
    repetitions = 0;
    intervalDays = 0;
    easeFactor = Math.max(1.3, prevEase - 0.2);
    status = 'revision';
  } else if (rating === 'hard') {
    repetitions = Math.max(1, prevReps);
    intervalDays = prevInterval <= 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
    easeFactor = Math.max(1.3, prevEase - 0.15);
    status = 'revision';
  } else if (rating === 'good') {
    repetitions = prevReps + 1;
    if (repetitions === 1) intervalDays = 1;
    else if (repetitions === 2) intervalDays = 3;
    else intervalDays = Math.max(4, Math.round(prevInterval * prevEase));
    status = repetitions >= 2 ? 'learned' : 'revision';
  } else {
    // easy
    repetitions = prevReps + 1;
    if (repetitions === 1) intervalDays = 4;
    else intervalDays = Math.max(6, Math.round((prevInterval || 3) * prevEase * 1.3));
    easeFactor = Math.min(3.2, prevEase + 0.15);
    status = 'learned';
  }

  const nextReview = new Date(now.getTime() + intervalDays * 86400000);
  return {
    ...card,
    status,
    intervalDays,
    easeFactor: Number(easeFactor.toFixed(2)),
    repetitions,
    lastReviewedAt: now.toISOString(),
    nextReviewAt: nextReview.toISOString(),
  };
}

export function isCardDueForReview(card: FlashcardItem, nowMs = Date.now()): boolean {
  if (!card.nextReviewAt) return card.status !== 'learned';
  return Date.parse(card.nextReviewAt) <= nowMs;
}
