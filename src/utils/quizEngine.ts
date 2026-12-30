import { QUESTION_BANK } from '../data/questionBank';
import type { DifficultyLevel, QuestionType, QuizQuestion } from '../types';

export function shuffleArray<T>(items: T[], seed?: number): T[] {
  const arr = [...items];
  let s = seed ?? Math.floor(Math.random() * 1_000_000);
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function selectQuizQuestions(params: {
  subjectId: string;
  topic?: string;
  difficulty: DifficultyLevel;
  count: number;
  questionTypes: QuestionType[];
  seenQuestionIds: string[];
}): QuizQuestion[] {
  const { subjectId, topic, difficulty, count, questionTypes, seenQuestionIds } = params;
  const seen = new Set(seenQuestionIds);
  const typeSet = new Set(questionTypes);

  const byType = QUESTION_BANK.filter((q) => typeSet.has(q.type));
  const poolSource = byType.length > 0 ? byType : QUESTION_BANK;

  // Priority buckets: unseen exact subject+topic+diff -> unseen subject+topic -> unseen subject -> seen subject -> global fallback
  const buckets = [
    poolSource.filter(
      (q) =>
        !seen.has(q.id) &&
        q.subjectId === subjectId &&
        (!topic || topic === 'All Topics' || q.topic === topic) &&
        q.difficulty === difficulty
    ),
    poolSource.filter(
      (q) =>
        !seen.has(q.id) &&
        q.subjectId === subjectId &&
        (!topic || topic === 'All Topics' || q.topic === topic)
    ),
    poolSource.filter((q) => !seen.has(q.id) && q.subjectId === subjectId),
    poolSource.filter((q) => q.subjectId === subjectId),
    poolSource.filter((q) => !seen.has(q.id) && q.difficulty === difficulty),
    poolSource.filter((q) => !seen.has(q.id)),
  ];

  const picked: QuizQuestion[] = [];
  const usedIds = new Set<string>();
  for (const bucket of buckets) {
    for (const q of shuffleArray(bucket)) {
      if (picked.length >= count) break;
      if (!usedIds.has(q.id)) {
        usedIds.add(q.id);
        picked.push(q);
      }
    }
    if (picked.length >= count) break;
  }
  return picked;
}

export function selectDailyChallengeQuestions(dateKey: string, count = 5): QuizQuestion[] {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const shuffled = shuffleArray(QUESTION_BANK, hash);
  const chosen: QuizQuestion[] = [];
  const subjectsUsed = new Set<string>();
  for (const q of shuffled) {
    if (chosen.length >= count) break;
    if (!subjectsUsed.has(q.subjectId)) {
      subjectsUsed.add(q.subjectId);
      chosen.push(q);
    }
  }
  for (const q of shuffled) {
    if (chosen.length >= count) break;
    if (!chosen.some((c) => c.id === q.id)) chosen.push(q);
  }
  return chosen;
}

export function evaluateAnswer(question: QuizQuestion, userAnswer: string | Record<string, string>): boolean {
  if (question.type === 'match') {
    if (!question.matchPairs || typeof userAnswer !== 'object' || userAnswer === null) return false;
    return question.matchPairs.every((pair) => userAnswer[pair.left] === pair.right);
  }
  if (typeof userAnswer !== 'string') return false;
  const normUser = userAnswer.trim().toLowerCase();
  const normCorrect = question.correctAnswer.trim().toLowerCase();
  if (!normUser) return false;
  if (question.type === 'mcq' || question.type === 'true_false') {
    return normUser === normCorrect;
  }
  if (question.type === 'numerical') {
    const parseNum = (s: string) => {
      const m = s.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
      return m ? Number(m[0]) : Number.NaN;
    };
    const uNum = parseNum(userAnswer);
    const cNum = parseNum(question.correctAnswer);
    if (Number.isNaN(uNum) || Number.isNaN(cNum)) return false;
    const tol = question.numericTolerance ?? 0.01;
    return Math.abs(uNum - cNum) <= tol;
  }
  if (question.type === 'fill_blank') {
    return normUser === normCorrect || normUser.includes(normCorrect);
  }
  // short_answer checks expected keywords or close phrase match
  if (question.keywords && question.keywords.length > 0) {
    const matches = question.keywords.filter((k) => normUser.includes(k.toLowerCase()));
    return matches.length >= Math.min(2, question.keywords.length);
  }
  return normUser.includes(normCorrect.slice(0, Math.min(10, normCorrect.length)));
}
