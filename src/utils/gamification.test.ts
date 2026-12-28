import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPersonalizedRecommendations,
  calculateQuizXp,
  computeNextStreak,
  evaluateUnlockedBadges,
  getLevelForXp,
} from './gamification';

test('getLevelForXp resolves level boundaries accurately', () => {
  assert.equal(getLevelForXp(0).current.level, 1);
  assert.equal(getLevelForXp(149).current.level, 1);
  assert.equal(getLevelForXp(150).current.level, 2);
  assert.equal(getLevelForXp(5500).current.level, 10);
  assert.equal(getLevelForXp(9000).next, null);
  assert.equal(getLevelForXp(9000).progressPercent, 100);
});

test('calculateQuizXp awards tier-based XP, bonuses, and blocks repeat exploits', () => {
  const expertPerfect = calculateQuizXp({
    difficulty: 'expert',
    correctCount: 5,
    totalQuestions: 5,
    isFirstTimeSet: true,
    includeDailyBonus: true,
  });
  assert.equal(expertPerfect.answerXp, 250);
  assert.equal(expertPerfect.completionBonus, 20);
  assert.equal(expertPerfect.perfectBonus, 50);
  assert.equal(expertPerfect.dailyBonus, 10);
  assert.equal(expertPerfect.totalXp, 330);
  assert.equal(expertPerfect.isPerfect, true);

  const repeated = calculateQuizXp({
    difficulty: 'expert',
    correctCount: 5,
    totalQuestions: 5,
    isFirstTimeSet: false,
    includeDailyBonus: false,
  });
  assert.equal(repeated.totalXp, 0);

  const wrong = calculateQuizXp({
    difficulty: 'beginner',
    correctCount: 0,
    totalQuestions: 5,
    isFirstTimeSet: true,
    includeDailyBonus: false,
  });
  assert.equal(wrong.answerXp, 0);
  assert.equal(wrong.perfectBonus, 0);
});

test('computeNextStreak increments consecutive days and resets after gaps', () => {
  assert.deepEqual(computeNextStreak('2026-12-24', 4, '2026-12-25'), {
    streak: 5,
    awardedDailyBonus: true,
  });
  assert.deepEqual(computeNextStreak('2026-12-25', 5, '2026-12-25'), {
    streak: 5,
    awardedDailyBonus: false,
  });
  assert.deepEqual(computeNextStreak('2026-12-20', 5, '2026-12-25'), {
    streak: 1,
    awardedDailyBonus: true,
  });
});

test('evaluateUnlockedBadges unlocks eligible badges without duplicates', () => {
  const newly = evaluateUnlockedBadges(
    {
      quizzesCompleted: 5,
      questionsAttempted: 105,
      streak: 7,
      perfectScores: 3,
      unlockedBadges: ['first_quiz'],
    },
    [
      {
        id: '1', ownerId: 'u', subjectId: 'physics', subjectName: 'Physics', topic: 'Optics',
        difficulty: 'intermediate', totalQuestions: 10, correctCount: 9, accuracy: 90,
        xpEarned: 200, isPerfect: false, isDailyChallenge: false, durationSeconds: 60,
        questionIds: [], createdAt: '2026-12-25T00:00:00Z',
      },
      {
        id: '2', ownerId: 'u', subjectId: 'algebra', subjectName: 'Algebra', topic: 'Linear',
        difficulty: 'beginner', totalQuestions: 5, correctCount: 2, accuracy: 40,
        xpEarned: 40, isPerfect: false, isDailyChallenge: false, durationSeconds: 40,
        questionIds: [], createdAt: '2026-12-25T00:00:00Z',
      },
      {
        id: '3', ownerId: 'u', subjectId: 'ai', subjectName: 'AI', topic: 'Search',
        difficulty: 'advanced', totalQuestions: 5, correctCount: 5, accuracy: 100,
        xpEarned: 220, isPerfect: true, isDailyChallenge: false, durationSeconds: 50,
        questionIds: [], createdAt: '2026-12-25T00:00:00Z',
      },
    ]
  );
  const ids = newly.map((b) => b.id);
  assert.equal(ids.includes('first_quiz'), false);
  assert.equal(ids.includes('first_perfect'), true);
  assert.equal(ids.includes('q_100'), true);
  assert.equal(ids.includes('streak_5'), true);
  assert.equal(ids.includes('streak_7'), true);
  assert.equal(ids.includes('subject_master'), true);
  assert.equal(ids.includes('knowledge_explorer'), true);
  assert.equal(ids.includes('quiz_champion'), true);
});

test('buildPersonalizedRecommendations classifies weak and strong topics', () => {
  const recs = buildPersonalizedRecommendations([
    {
      id: '1', ownerId: 'u', subjectId: 'algebra', subjectName: 'Algebra', topic: 'Quadratics',
      difficulty: 'beginner', totalQuestions: 10, correctCount: 4, accuracy: 40,
      xpEarned: 60, isPerfect: false, isDailyChallenge: false, durationSeconds: 90,
      questionIds: [], createdAt: '2026-12-25T00:00:00Z',
    },
    {
      id: '2', ownerId: 'u', subjectId: 'physics', subjectName: 'Physics', topic: 'Mechanics',
      difficulty: 'intermediate', totalQuestions: 10, correctCount: 9, accuracy: 90,
      xpEarned: 200, isPerfect: false, isDailyChallenge: false, durationSeconds: 90,
      questionIds: [], createdAt: '2026-12-25T00:00:00Z',
    },
  ]);
  assert.equal(recs.weakTopics.length, 1);
  assert.equal(recs.weakTopics[0].topic, 'Quadratics');
  assert.equal(recs.strongTopics.length, 1);
  assert.equal(recs.strongTopics[0].topic, 'Mechanics');
  assert.equal(recs.strongTopics[0].recommendedDifficulty, 'advanced');
});
