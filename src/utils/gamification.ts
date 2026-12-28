import type {
  BadgeDefinition,
  DifficultyLevel,
  LevelDefinition,
  QuizAttempt,
  UserProfile,
} from '../types';

export const XP_PER_CORRECT: Record<DifficultyLevel, number> = {
  beginner: 10,
  intermediate: 20,
  advanced: 30,
  expert: 50,
};

export const QUIZ_COMPLETION_BONUS = 20;
export const PERFECT_QUIZ_BONUS = 50;
export const DAILY_ACTIVITY_BONUS = 10;

export const LEVELS: LevelDefinition[] = [
  { level: 1, title: 'Beginner', minXp: 0 },
  { level: 2, title: 'Learner', minXp: 150 },
  { level: 3, title: 'Explorer', minXp: 350 },
  { level: 4, title: 'Achiever', minXp: 650 },
  { level: 5, title: 'Knowledge Seeker', minXp: 1050 },
  { level: 6, title: 'Scholar', minXp: 1550 },
  { level: 7, title: 'Expert', minXp: 2200 },
  { level: 8, title: 'Master', minXp: 3000 },
  { level: 9, title: 'Champion', minXp: 4000 },
  { level: 10, title: 'Grandmaster', minXp: 5500 },
];

export const BADGES: BadgeDefinition[] = [
  { id: 'first_quiz', title: 'First Quiz Completed', description: 'Completed your very first quiz session.', requirement: '1 quiz completed', icon: 'book' },
  { id: 'first_perfect', title: 'First Perfect Score', description: 'Scored 100% accuracy on a quiz.', requirement: '1 perfect quiz', icon: 'star' },
  { id: 'q_100', title: '100 Questions Answered', description: 'Answered one hundred practice questions.', requirement: '100 questions', icon: 'target' },
  { id: 'q_500', title: '500 Questions Answered', description: 'Serious dedication to active recall.', requirement: '500 questions', icon: 'target' },
  { id: 'q_1000', title: '1000 Questions Answered', description: 'A true master of repetition and retention.', requirement: '1000 questions', icon: 'award' },
  { id: 'streak_5', title: '5-Day Learning Streak', description: 'Studied five consecutive days.', requirement: '5-day streak', icon: 'flame' },
  { id: 'streak_7', title: '7-Day Learning Streak', description: 'Maintained a full week of daily learning.', requirement: '7-day streak', icon: 'flame' },
  { id: 'streak_30', title: '30-Day Learning Streak', description: 'Thirty days straight of consistent growth.', requirement: '30-day streak', icon: 'flame' },
  { id: 'subject_master', title: 'Subject Master', description: 'Achieved 90%+ accuracy with 10+ questions in one subject.', requirement: '90%+ mastery', icon: 'trophy' },
  { id: 'consistent_learner', title: 'Consistent Learner', description: 'Completed at least five full quizzes.', requirement: '5 quizzes', icon: 'zap' },
  { id: 'quiz_champion', title: 'Quiz Champion', description: 'Earned three or more perfect scores.', requirement: '3 perfect scores', icon: 'trophy' },
  { id: 'knowledge_explorer', title: 'Knowledge Explorer', description: 'Studied three or more distinct subjects.', requirement: '3 subjects', icon: 'compass' },
];

export function getLevelForXp(xp: number): {
  current: LevelDefinition;
  next: LevelDefinition | null;
  progressPercent: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let current = LEVELS[0];
  for (const lvl of LEVELS) {
    if (safeXp >= lvl.minXp) {
      current = lvl;
    } else {
      break;
    }
  }
  const nextIndex = LEVELS.findIndex((l) => l.level === current.level) + 1;
  const next = nextIndex < LEVELS.length ? LEVELS[nextIndex] : null;
  if (!next) {
    return {
      current,
      next: null,
      progressPercent: 100,
      xpIntoLevel: safeXp - current.minXp,
      xpForNextLevel: 0,
    };
  }
  const span = next.minXp - current.minXp;
  const xpIntoLevel = safeXp - current.minXp;
  return {
    current,
    next,
    progressPercent: Math.min(100, Math.max(0, Math.round((xpIntoLevel / span) * 100))),
    xpIntoLevel,
    xpForNextLevel: next.minXp - safeXp,
  };
}

export function getTodayKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function computeNextStreak(lastActiveDate: string, currentStreak: number, todayKey = getTodayKey()): {
  streak: number;
  awardedDailyBonus: boolean;
} {
  if (lastActiveDate === todayKey) {
    return { streak: Math.max(1, currentStreak), awardedDailyBonus: false };
  }
  if (!lastActiveDate) {
    return { streak: 1, awardedDailyBonus: true };
  }
  const lastMs = Date.parse(`${lastActiveDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  const diffDays = Math.round((todayMs - lastMs) / 86400000);
  if (diffDays === 1) {
    return { streak: currentStreak + 1, awardedDailyBonus: true };
  }
  return { streak: 1, awardedDailyBonus: true };
}

export function calculateQuizXp(params: {
  difficulty: DifficultyLevel;
  correctCount: number;
  totalQuestions: number;
  isFirstTimeSet: boolean;
  includeDailyBonus: boolean;
}): {
  answerXp: number;
  completionBonus: number;
  perfectBonus: number;
  dailyBonus: number;
  totalXp: number;
  isPerfect: boolean;
} {
  const { difficulty, correctCount, totalQuestions, isFirstTimeSet, includeDailyBonus } = params;
  const safeCorrect = Math.max(0, Math.min(correctCount, totalQuestions));
  const isPerfect = totalQuestions > 0 && safeCorrect === totalQuestions;
  // Anti-exploit: repeating the exact same question set grants 0 duplicate XP
  if (!isFirstTimeSet) {
    return {
      answerXp: 0,
      completionBonus: 0,
      perfectBonus: 0,
      dailyBonus: 0,
      totalXp: 0,
      isPerfect,
    };
  }
  const answerXp = safeCorrect * XP_PER_CORRECT[difficulty];
  const completionBonus = totalQuestions > 0 ? QUIZ_COMPLETION_BONUS : 0;
  const perfectBonus = isPerfect && totalQuestions >= 3 ? PERFECT_QUIZ_BONUS : 0;
  const dailyBonus = includeDailyBonus ? DAILY_ACTIVITY_BONUS : 0;
  return {
    answerXp,
    completionBonus,
    perfectBonus,
    dailyBonus,
    totalXp: answerXp + completionBonus + perfectBonus + dailyBonus,
    isPerfect,
  };
}

export function evaluateUnlockedBadges(
  profile: Pick<
    UserProfile,
    'quizzesCompleted' | 'questionsAttempted' | 'streak' | 'perfectScores' | 'unlockedBadges'
  >,
  attempts: QuizAttempt[]
): BadgeDefinition[] {
  const already = new Set(profile.unlockedBadges ?? []);
  const newlyUnlocked: BadgeDefinition[] = [];

  const subjectStats = new Map<string, { attempted: number; correct: number }>();
  for (const a of attempts) {
    const prev = subjectStats.get(a.subjectId) ?? { attempted: 0, correct: 0 };
    subjectStats.set(a.subjectId, {
      attempted: prev.attempted + a.totalQuestions,
      correct: prev.correct + a.correctCount,
    });
  }
  const hasSubjectMaster = Array.from(subjectStats.values()).some(
    (s) => s.attempted >= 10 && s.correct / s.attempted >= 0.9
  );
  const subjectsStudiedCount = subjectStats.size;

  const checks: Array<[string, boolean]> = [
    ['first_quiz', profile.quizzesCompleted >= 1],
    ['first_perfect', profile.perfectScores >= 1],
    ['q_100', profile.questionsAttempted >= 100],
    ['q_500', profile.questionsAttempted >= 500],
    ['q_1000', profile.questionsAttempted >= 1000],
    ['streak_5', profile.streak >= 5],
    ['streak_7', profile.streak >= 7],
    ['streak_30', profile.streak >= 30],
    ['subject_master', hasSubjectMaster],
    ['consistent_learner', profile.quizzesCompleted >= 5],
    ['quiz_champion', profile.perfectScores >= 3],
    ['knowledge_explorer', subjectsStudiedCount >= 3],
  ];

  for (const [id, met] of checks) {
    if (met && !already.has(id)) {
      const def = BADGES.find((b) => b.id === id);
      if (def) newlyUnlocked.push(def);
    }
  }
  return newlyUnlocked;
}

export interface TopicRecommendation {
  subjectId: string;
  subjectName: string;
  topic: string;
  accuracy: number;
  attempts: number;
  recommendedDifficulty: DifficultyLevel;
  status: 'strong' | 'developing' | 'weak';
  reason: string;
}

export function buildPersonalizedRecommendations(attempts: QuizAttempt[]): {
  strongTopics: TopicRecommendation[];
  weakTopics: TopicRecommendation[];
  allTopics: TopicRecommendation[];
} {
  const bucket = new Map<
    string,
    { subjectId: string; subjectName: string; topic: string; correct: number; total: number; attempts: number }
  >();
  for (const a of attempts) {
    const key = `${a.subjectId}::${a.topic}`;
    const prev = bucket.get(key) ?? {
      subjectId: a.subjectId,
      subjectName: a.subjectName,
      topic: a.topic,
      correct: 0,
      total: 0,
      attempts: 0,
    };
    prev.correct += a.correctCount;
    prev.total += a.totalQuestions;
    prev.attempts += 1;
    bucket.set(key, prev);
  }

  const allTopics: TopicRecommendation[] = Array.from(bucket.values()).map((b) => {
    const accuracy = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
    let status: 'strong' | 'developing' | 'weak' = 'developing';
    let recommendedDifficulty: DifficultyLevel = 'intermediate';
    let reason = 'Keep practicing at intermediate difficulty to reach mastery.';
    if (accuracy >= 80) {
      status = 'strong';
      recommendedDifficulty = accuracy >= 92 ? 'expert' : 'advanced';
      reason = `Strong accuracy (${accuracy}%). Ready to step up to ${recommendedDifficulty} questions.`;
    } else if (accuracy < 65) {
      status = 'weak';
      recommendedDifficulty = 'beginner';
      reason = `Needs reinforcement (${accuracy}% accuracy). Practice fundamentals with a revision quiz.`;
    }
    return {
      subjectId: b.subjectId,
      subjectName: b.subjectName,
      topic: b.topic,
      accuracy,
      attempts: b.attempts,
      recommendedDifficulty,
      status,
      reason,
    };
  });

  allTopics.sort((a, b) => a.accuracy - b.accuracy);
  return {
    weakTopics: allTopics.filter((t) => t.status === 'weak'),
    strongTopics: [...allTopics].filter((t) => t.status === 'strong').sort((a, b) => b.accuracy - a.accuracy),
    allTopics,
  };
}
