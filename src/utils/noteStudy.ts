/* ------------------------------------------------------------------ */
/* One-click Notes/Documents → Quiz + Flashcards (local fallback).     */
/*                                                                     */
/* AI generators (requestAiQuizQuestions / requestAiFlashcards) are    */
/* tried first by the component; these builders guarantee the feature  */
/* still works offline / without an API key, grounded in the actual    */
/* note text: definition sentences become "What is X?" cards and       */
/* key terms become cloze MCQs with distractors from the same note.    */
/* ------------------------------------------------------------------ */

import type { FlashcardItem, QuizQuestion } from '../types';

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'has', 'have', 'had', 'its', 'into', 'than', 'then', 'when', 'which',
  'their', 'there', 'these', 'those', 'also', 'such', 'each', 'other',
  'more', 'most', 'used', 'using', 'use', 'can', 'will', 'would', 'should',
  'about', 'between', 'through', 'because', 'where', 'while', 'being',
  'been', 'does', 'done', 'make', 'made', 'like', 'over', 'under', 'after',
  'before', 'during', 'within', 'without', 'however', 'therefore',
]);

/** Strip markdown decoration so sentences read cleanly. */
export function cleanStudyText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+(.+)$/gm, '$1.') // heading becomes its own sentence
    .replace(/[*_`>#]/g, '')
    .replace(/^\s*[-+•]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitSentences(text: string): string[] {
  return cleanStudyText(text)
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 35 && s.length <= 320 && /[a-zA-Z]{3}/.test(s));
}

/** Candidate key term of a sentence: capitalised phrase, else longest word. */
export function keyTermOf(sentence: string): string | null {
  const capitalised = sentence.match(
    /\b([A-Z][a-zA-Z]{2,}(?:\s+(?:of|the|and)\s+[A-Z][a-zA-Z]{2,}|\s+[A-Z][a-zA-Z]{2,})?)\b/,
  );
  // Skip a capitalised word that is merely the sentence opener.
  if (capitalised && capitalised.index !== undefined && capitalised.index > 0) {
    return capitalised[1];
  }
  const words = sentence
    .replace(/[^a-zA-Z\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 6 && !STOPWORDS.has(w.toLowerCase()));
  if (words.length === 0) return null;
  return words.sort((a, b) => b.length - a.length)[0];
}

function definitionSubject(sentence: string): string | null {
  const m = /^([A-Z][\w\s()/-]{2,50}?)\s+(?:is|are|was|were|means|refers to)\b/.exec(sentence);
  if (!m) return null;
  const subject = m[1].trim();
  if (/^(it|this|that|there|he|she|they|we|you)$/i.test(subject)) return null;
  return subject;
}

function deterministicShuffle<T>(items: T[], seedText: string): T[] {
  let seed = 0;
  for (let i = 0; i < seedText.length; i += 1) seed = (seed * 31 + seedText.charCodeAt(i)) >>> 0;
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildLocalFlashcardsFromText(
  title: string,
  text: string,
  count = 8,
): Array<{ question: string; answer: string; hint?: string }> {
  const sentences = splitSentences(text);
  const cards: Array<{ question: string; answer: string; hint?: string }> = [];
  const used = new Set<string>();

  for (const sentence of sentences) {
    if (cards.length >= count) break;
    const subject = definitionSubject(sentence);
    if (subject && !used.has(subject.toLowerCase())) {
      used.add(subject.toLowerCase());
      cards.push({ question: `What is ${subject}?`, answer: sentence });
    }
  }
  for (const sentence of sentences) {
    if (cards.length >= count) break;
    const term = keyTermOf(sentence);
    if (!term || used.has(term.toLowerCase())) continue;
    used.add(term.toLowerCase());
    cards.push({
      question: `Fill in the blank: ${sentence.replace(term, '_____')}`,
      answer: term,
      hint: `From "${title}"`,
    });
  }
  if (cards.length === 0) {
    const cleaned = cleanStudyText(text);
    if (cleaned) {
      cards.push({
        question: `What are the key points of "${title}"?`,
        answer: cleaned.slice(0, 300),
      });
    }
  }
  return cards.slice(0, count);
}

export function toFlashcardItems(
  generated: Array<{ question: string; answer: string; hint?: string }>,
): FlashcardItem[] {
  return generated
    .filter((g) => g.question?.trim() && g.answer?.trim())
    .map((g, i) => ({
      id: `fc_${Date.now()}_${i}`,
      question: g.question.trim(),
      answer: g.answer.trim(),
      hint: g.hint,
      status: 'new' as const,
    }));
}

export function buildLocalQuizFromText(
  title: string,
  text: string,
  count = 5,
): QuizQuestion[] {
  const sentences = splitSentences(text);
  const termPool = Array.from(
    new Set(
      sentences
        .map((s) => keyTermOf(s))
        .filter((t): t is string => Boolean(t)),
    ),
  );
  const questions: QuizQuestion[] = [];
  const usedTerms = new Set<string>();

  for (const sentence of sentences) {
    if (questions.length >= count) break;
    const subject = definitionSubject(sentence);
    const term = subject ?? keyTermOf(sentence);
    if (!term || usedTerms.has(term.toLowerCase())) continue;
    const distractors = deterministicShuffle(
      termPool.filter((t) => t.toLowerCase() !== term.toLowerCase()),
      `${title}:${term}`,
    ).slice(0, 3);
    if (distractors.length < 2) continue;
    usedTerms.add(term.toLowerCase());
    const prompt = sentence.includes(term)
      ? `Fill in the blank: ${sentence.replace(term, '_____')}`
      : `Which term is described here? "${sentence}"`;
    questions.push({
      id: `notequiz_${Date.now()}_${questions.length}`,
      subjectId: 'general',
      topic: title,
      difficulty: 'beginner',
      type: 'mcq',
      prompt,
      options: deterministicShuffle([term, ...distractors], `${term}:${sentence.length}`),
      correctAnswer: term,
      explanation: sentence,
    });
  }
  return questions;
}

const SUBJECT_KEYWORDS: Array<{ id: string; name: string; words: string[] }> = [
  { id: 'physics', name: 'Physics', words: ['force', 'velocity', 'newton', 'optics', 'thermodynamics', 'momentum', 'circuit', 'voltage'] },
  { id: 'chemistry', name: 'Chemistry', words: ['atom', 'molecule', 'acid', 'reaction', 'element', 'compound', 'electron', 'bond'] },
  { id: 'biology', name: 'Biology', words: ['cell', 'dna', 'photosynthesis', 'organism', 'gene', 'protein', 'enzyme'] },
  { id: 'mathematics', name: 'Mathematics', words: ['equation', 'algebra', 'geometry', 'calculus', 'triangle', 'integral', 'probability'] },
  { id: 'cs', name: 'Computer Science', words: ['algorithm', 'programming', 'database', 'software', 'computer', 'code', 'data structure'] },
  { id: 'english', name: 'English', words: ['grammar', 'verb', 'noun', 'sentence', 'vocabulary', 'essay'] },
];

/** Best-effort subject guess so AI quiz questions land in a real subject. */
export function guessSubject(title: string, text: string): { subjectId: string; subjectName: string } {
  const haystack = `${title} ${text.slice(0, 4000)}`.toLowerCase();
  let best: { subjectId: string; subjectName: string } | null = null;
  let bestScore = 0;
  for (const s of SUBJECT_KEYWORDS) {
    const score = s.words.reduce(
      (sum, w) => sum + (haystack.includes(w) ? (title.toLowerCase().includes(w) ? 3 : 1) : 0),
      0,
    );
    if (score > bestScore) {
      bestScore = score;
      best = { subjectId: s.id, subjectName: s.name };
    }
  }
  return best ?? { subjectId: 'general', subjectName: title || 'General' };
}

/** True when there is enough text to build anything meaningful. */
export function hasEnoughStudyText(text: string): boolean {
  return cleanStudyText(text).length >= 80;
}
