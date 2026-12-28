import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, testFirestoreConnection } from '../firebase';
import type {
  ActivityEntry,
  AppView,
  BadgeDefinition,
  ChatMessage,
  DailyChallengeRecord,
  DifficultyLevel,
  DocumentSummary,
  FlashcardSet,
  LanguageOption,
  QuizAttempt,
  StudyDocument,
  UserProfile,
} from '../types';
import {
  calculateQuizXp,
  computeNextStreak,
  evaluateUnlockedBadges,
  getLevelForXp,
  getTodayKey,
  getWeekKey,
} from '../utils/gamification';
import {
  deleteAllUserRecords,
  fetchActivities,
  fetchDailyChallenges,
  fetchFlashcardSets,
  fetchQuizAttempts,
  fetchUserDocuments,
  fetchUserProfile,
  loadGuestSnapshot,
  removeUserDocument,
  saveActivity,
  saveChatMessage,
  saveDailyChallengeRecord,
  saveDocumentSummary,
  saveFlashcardSet,
  saveGuestSnapshot,
  saveQuizAttempt,
  saveStudyDocument,
  saveUserProfile,
  syncLeaderboardEntry,
} from '../services/storageService';

export interface ToastNotice {
  id: string;
  title: string;
  kind: 'info' | 'success' | 'warning' | 'error';
}

export interface QuizLaunchPreset {
  subjectId: string;
  topic?: string;
  difficulty?: DifficultyLevel;
}

export interface LevelUpEvent {
  level: number;
  title: string;
  badges: BadgeDefinition[];
}

interface PendingAuthAction {
  type: 'ask_ai';
  docId: string;
  question?: string;
}

interface AppContextValue {
  view: AppView;
  setView: (v: AppView) => void;
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  guestTheme: 'light' | 'dark';
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  preferredLanguage: LanguageOption;
  setPreferredLanguage: (lang: LanguageOption) => void;

  documents: StudyDocument[];
  activeDocId: string | null;
  setActiveDocId: (id: string | null) => void;
  activeDocTab: 'summary' | 'chat' | 'preview';
  setActiveDocTab: (t: 'summary' | 'chat' | 'preview') => void;
  addDocument: (docItem: StudyDocument) => Promise<{ duplicate: boolean; doc: StudyDocument }>;
  deleteDocument: (docId: string) => Promise<void>;
  saveSummaryForDoc: (docId: string, summary: DocumentSummary) => Promise<void>;
  appendChatMessage: (docId: string, msg: ChatMessage) => Promise<void>;

  attempts: QuizAttempt[];
  seenQuestionIds: string[];
  recordQuizCompletion: (params: {
    subjectId: string;
    subjectName: string;
    topic: string;
    difficulty: DifficultyLevel;
    totalQuestions: number;
    correctCount: number;
    durationSeconds: number;
    questionIds: string[];
    isDailyChallenge?: boolean;
  }) => Promise<{ xpAwarded: number; isDuplicateSet: boolean; levelUp: LevelUpEvent | null }>;

  flashcardSets: FlashcardSet[];
  saveFlashcards: (setItem: FlashcardSet) => Promise<void>;

  activities: ActivityEntry[];
  dailyRecords: DailyChallengeRecord[];

  quizPreset: QuizLaunchPreset | null;
  launchQuizPreset: (preset: QuizLaunchPreset) => void;
  clearQuizPreset: () => void;

  authModalOpen: boolean;
  authModalMessage: string;
  openAuthModal: (message?: string, pendingAction?: PendingAuthAction) => void;
  closeAuthModal: () => void;
  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserSettings: (patch: Partial<Pick<UserProfile, 'displayName' | 'notificationsEnabled' | 'showOnLeaderboard' | 'selectedSubjects' | 'preferredLanguage' | 'theme'>>) => Promise<void>;
  deleteAccount: () => Promise<void>;

  pendingChatQuestion: string | null;
  clearPendingChatQuestion: () => void;

  levelUpEvent: LevelUpEvent | null;
  dismissLevelUp: () => void;

  toasts: ToastNotice[];
  notify: (title: string, kind?: ToastNotice['kind']) => void;
  dismissToast: (id: string) => void;

  // Derived real stats (for signed-in user or guest session)
  stats: {
    totalXp: number;
    weeklyXp: number;
    level: number;
    levelTitle: string;
    levelProgress: number;
    xpToNext: number;
    streak: number;
    quizzesCompleted: number;
    questionsAttempted: number;
    correctAnswers: number;
    accuracy: number;
    perfectScores: number;
    totalStudyMinutes: number;
    cardsLearned: number;
    unlockedBadges: string[];
  };
}

const AppContext = createContext<AppContextValue | null>(null);

function makeDefaultProfile(user: User, theme: 'light' | 'dark', lang: LanguageOption): UserProfile {
  const now = new Date().toISOString();
  return {
    uid: user.uid,
    displayName: user.displayName || user.email?.split('@')[0] || 'Student',
    email: user.email || '',
    photoURL: user.photoURL || '',
    preferredLanguage: lang,
    theme,
    notificationsEnabled: true,
    showOnLeaderboard: true,
    selectedSubjects: ['physics', 'data_analytics', 'ai', 'algebra'],
    totalXp: 0,
    weeklyXp: 0,
    weeklyXpResetKey: getWeekKey(),
    level: 1,
    streak: 0,
    lastActiveDate: '',
    quizzesCompleted: 0,
    questionsAttempted: 0,
    correctAnswers: 0,
    perfectScores: 0,
    totalStudyMinutes: 0,
    cardsLearned: 0,
    unlockedBadges: [],
    createdAt: now,
    updatedAt: now,
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const guestInit = useMemo(() => loadGuestSnapshot(), []);

  const [view, setView] = useState<AppView>('home');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [guestTheme, setGuestTheme] = useState<'light' | 'dark'>(guestInit.theme);
  const [guestLanguage, setGuestLanguage] = useState<LanguageOption>(guestInit.language);
  const [documents, setDocuments] = useState<StudyDocument[]>(guestInit.documents);
  const [activeDocId, setActiveDocId] = useState<string | null>(guestInit.documents[0]?.id ?? null);
  const [activeDocTab, setActiveDocTab] = useState<'summary' | 'chat' | 'preview'>('summary');
  const [attempts, setAttempts] = useState<QuizAttempt[]>(guestInit.attempts);
  const [seenQuestionIds, setSeenQuestionIds] = useState<string[]>(guestInit.seenQuestionIds);
  const [flashcardSets, setFlashcardSets] = useState<FlashcardSet[]>(guestInit.flashcardSets);
  const [activities, setActivities] = useState<ActivityEntry[]>(guestInit.activities);
  const [dailyRecords, setDailyRecords] = useState<DailyChallengeRecord[]>(guestInit.dailyRecords);

  const [quizPreset, setQuizPreset] = useState<QuizLaunchPreset | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMessage, setAuthModalMessage] = useState(
    'Unlock AI-powered learning. Sign in to ask questions and explore your documents.'
  );
  const [pendingAction, setPendingAction] = useState<PendingAuthAction | null>(null);
  const [pendingChatQuestion, setPendingChatQuestion] = useState<string | null>(null);
  const [levelUpEvent, setLevelUpEvent] = useState<LevelUpEvent | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const theme: 'light' | 'dark' = profile?.theme ?? guestTheme;
  const preferredLanguage: LanguageOption = profile?.preferredLanguage ?? guestLanguage;

  // Refs avoid stale closures inside onAuthStateChanged so guest PDFs & prefs always survive sign-in
  const docsRef = useRef(documents);
  const guestThemeRef = useRef(guestTheme);
  const guestLanguageRef = useRef(guestLanguage);
  useEffect(() => {
    docsRef.current = documents;
  }, [documents]);
  useEffect(() => {
    guestThemeRef.current = guestTheme;
  }, [guestTheme]);
  useEffect(() => {
    guestLanguageRef.current = guestLanguage;
  }, [guestLanguage]);

  // Apply Tailwind dark class cleanly on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#22141B' : '#FFF8F3');
    }
  }, [theme]);

  const notify = useCallback((title: string, kind: ToastNotice['kind'] = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Persist guest workspace in localStorage whenever signed out
  useEffect(() => {
    if (!authReady || user) return;
    saveGuestSnapshot({
      documents,
      attempts,
      flashcardSets,
      activities,
      dailyRecords,
      seenQuestionIds,
      theme: guestTheme,
      language: guestLanguage,
    });
  }, [authReady, user, documents, attempts, flashcardSets, activities, dailyRecords, seenQuestionIds, guestTheme, guestLanguage]);

  // Boot Firestore connection check & Auth listener
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        let loadedProfile = await fetchUserProfile(nextUser.uid);
        if (!loadedProfile) {
          loadedProfile = makeDefaultProfile(nextUser, guestThemeRef.current, guestLanguageRef.current);
          await saveUserProfile(loadedProfile);
          await syncLeaderboardEntry(loadedProfile);
        } else if (loadedProfile.weeklyXpResetKey !== getWeekKey()) {
          loadedProfile = {
            ...loadedProfile,
            weeklyXp: 0,
            weeklyXpResetKey: getWeekKey(),
            updatedAt: new Date().toISOString(),
          };
          await saveUserProfile(loadedProfile);
        }
        setProfile(loadedProfile);

        const [remoteDocs, remoteAttempts, remoteCards, remoteActs, remoteDaily] =
          await Promise.all([
            fetchUserDocuments(nextUser.uid),
            fetchQuizAttempts(nextUser.uid),
            fetchFlashcardSets(nextUser.uid),
            fetchActivities(nextUser.uid),
            fetchDailyChallenges(nextUser.uid),
          ]);

        // Preserve any guest-uploaded documents across sign-in so context is never lost
        const mergedDocs = [...remoteDocs];
        const remoteHashes = new Set(remoteDocs.map((d) => d.contentHash));
        for (const gd of docsRef.current) {
          if (!remoteHashes.has(gd.contentHash)) {
            const migrated: StudyDocument = { ...gd, ownerId: nextUser.uid };
            mergedDocs.unshift(migrated);
            saveStudyDocument(nextUser.uid, migrated).catch(() => undefined);
          }
        }
        setDocuments(mergedDocs);
        setActiveDocId((prev) => prev || mergedDocs[0]?.id || null);
        setAttempts(remoteAttempts);
        setSeenQuestionIds(Array.from(new Set(remoteAttempts.flatMap((a) => a.questionIds))));
        setFlashcardSets(remoteCards);
        setActivities(remoteActs);
        setDailyRecords(remoteDaily);
      } catch (err) {
        console.error('Error hydrating user account:', err);
        notify('Signed in, but cloud data sync hit an issue.', 'warning');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Execute pending post-login action (e.g., return directly to the doc & open Ask AI)
  useEffect(() => {
    if (user && pendingAction) {
      if (pendingAction.type === 'ask_ai') {
        setActiveDocId(pendingAction.docId);
        setActiveDocTab('chat');
        setView('documents');
        if (pendingAction.question) {
          setPendingChatQuestion(pendingAction.question);
        }
      }
      setPendingAction(null);
      setAuthModalOpen(false);
    }
  }, [user, pendingAction]);

  const toggleTheme = useCallback(() => {
    const next: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark';
    setGuestTheme(next);
    if (profile && user) {
      const updated = { ...profile, theme: next, updatedAt: new Date().toISOString() };
      setProfile(updated);
      saveUserProfile(updated).catch(() => undefined);
    }
  }, [theme, profile, user]);

  const setPreferredLanguage = useCallback(
    (lang: LanguageOption) => {
      setGuestLanguage(lang);
      if (profile && user) {
        const updated = { ...profile, preferredLanguage: lang, updatedAt: new Date().toISOString() };
        setProfile(updated);
        saveUserProfile(updated).catch(() => undefined);
      }
    },
    [profile, user]
  );

  const pushActivity = useCallback(
    async (kind: ActivityEntry['kind'], title: string, xpDelta = 0) => {
      const entry: ActivityEntry = {
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: user?.uid || 'guest',
        kind,
        title,
        xpDelta,
        createdAt: new Date().toISOString(),
      };
      setActivities((prev) => [entry, ...prev].slice(0, 40));
      if (user) {
        saveActivity(user.uid, entry).catch(() => undefined);
      }
    },
    [user]
  );

  const addDocument = useCallback(
    async (docItem: StudyDocument) => {
      const existingDup = documents.find((d) => d.contentHash === docItem.contentHash);
      if (existingDup) {
        setActiveDocId(existingDup.id);
        notify(`"${existingDup.fileName}" is already processed in your library — opened cached copy.`, 'info');
        return { duplicate: true, doc: existingDup };
      }
      const nextDoc: StudyDocument = { ...docItem, ownerId: user?.uid || 'guest' };
      setDocuments((prev) => [nextDoc, ...prev]);
      setActiveDocId(nextDoc.id);
      if (user) {
        await saveStudyDocument(user.uid, nextDoc).catch(() => {
          notify('Document saved locally; cloud sync will retry.', 'warning');
        });
      }
      pushActivity('document', `Uploaded ${nextDoc.fileName}`, 0);
      return { duplicate: false, doc: nextDoc };
    },
    [documents, user, notify, pushActivity]
  );

  const deleteDocument = useCallback(
    async (docId: string) => {
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      setActiveDocId((prev) => (prev === docId ? null : prev));
      if (user) {
        await removeUserDocument(user.uid, docId).catch(() => undefined);
      }
      notify('Document removed from library.', 'info');
    },
    [user, notify]
  );

  const saveSummaryForDoc = useCallback(
    async (docId: string, summary: DocumentSummary) => {
      setDocuments((prev) =>
        prev.map((d) => {
          if (d.id !== docId) return d;
          return {
            ...d,
            summaries: { ...d.summaries, [`${summary.mode}:${summary.language}`]: summary },
            updatedAt: new Date().toISOString(),
          };
        })
      );
      if (user) {
        saveDocumentSummary(user.uid, docId, summary).catch(() => undefined);
      }
      pushActivity('summary', `Generated ${summary.mode} summary`, 0);
    },
    [user, pushActivity]
  );

  const appendChatMessage = useCallback(
    async (docId: string, msg: ChatMessage) => {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? { ...d, messages: [...d.messages, msg], updatedAt: new Date().toISOString() }
            : d
        )
      );
      if (user) {
        saveChatMessage(user.uid, docId, msg).catch(() => undefined);
      }
    },
    [user]
  );

  const recordQuizCompletion = useCallback(
    async (params: {
      subjectId: string;
      subjectName: string;
      topic: string;
      difficulty: DifficultyLevel;
      totalQuestions: number;
      correctCount: number;
      durationSeconds: number;
      questionIds: string[];
      isDailyChallenge?: boolean;
    }) => {
      const todayKey = getTodayKey();
      const sortedKey = [...params.questionIds].sort().join('|');
      const isDuplicateSet =
        !params.isDailyChallenge &&
        params.questionIds.length > 0 &&
        attempts.some(
          (a) =>
            [...a.questionIds].sort().join('|') === sortedKey &&
            a.difficulty === params.difficulty
        );

      const prevStreak = profile?.streak ?? 0;
      const prevLastActive = profile?.lastActiveDate ?? '';
      const streakInfo = computeNextStreak(prevLastActive, prevStreak, todayKey);
      const xpResult = calculateQuizXp({
        difficulty: params.difficulty,
        correctCount: params.correctCount,
        totalQuestions: params.totalQuestions,
        isFirstTimeSet: !isDuplicateSet,
        includeDailyBonus: streakInfo.awardedDailyBonus,
      });

      const accuracy =
        params.totalQuestions > 0
          ? Math.round((params.correctCount / params.totalQuestions) * 100)
          : 0;

      const attempt: QuizAttempt = {
        id: `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: user?.uid || 'guest',
        subjectId: params.subjectId,
        subjectName: params.subjectName,
        topic: params.topic,
        difficulty: params.difficulty,
        totalQuestions: params.totalQuestions,
        correctCount: params.correctCount,
        accuracy,
        xpEarned: xpResult.totalXp,
        isPerfect: xpResult.isPerfect,
        isDailyChallenge: Boolean(params.isDailyChallenge),
        durationSeconds: Math.max(1, Math.round(params.durationSeconds)),
        questionIds: params.questionIds,
        createdAt: new Date().toISOString(),
      };

      const nextAttempts = [attempt, ...attempts];
      setAttempts(nextAttempts);
      setSeenQuestionIds((prev) => Array.from(new Set([...prev, ...params.questionIds])));

      if (params.isDailyChallenge) {
        const record: DailyChallengeRecord = {
          dateKey: todayKey,
          correctCount: params.correctCount,
          totalQuestions: params.totalQuestions,
          xpEarned: xpResult.totalXp,
          createdAt: new Date().toISOString(),
        };
        setDailyRecords((prev) => [record, ...prev.filter((r) => r.dateKey !== todayKey)]);
        if (user) {
          saveDailyChallengeRecord(user.uid, record).catch(() => undefined);
        }
      }

      if (user) {
        saveQuizAttempt(user.uid, attempt).catch(() => undefined);
      }

      const prevLevel = profile ? getLevelForXp(profile.totalXp).current.level : 1;
      const baseXp = profile?.totalXp ?? attempts.reduce((s, a) => s + a.xpEarned, 0);
      const nextTotalXp = baseXp + xpResult.totalXp;
      const nextLevelInfo = getLevelForXp(nextTotalXp);

      const tempQuizzes = (profile?.quizzesCompleted ?? attempts.length) + 1;
      const tempAttempted =
        (profile?.questionsAttempted ?? attempts.reduce((s, a) => s + a.totalQuestions, 0)) +
        params.totalQuestions;
      const tempPerfect =
        (profile?.perfectScores ?? attempts.filter((a) => a.isPerfect).length) +
        (xpResult.isPerfect ? 1 : 0);

      const newlyUnlocked = evaluateUnlockedBadges(
        {
          quizzesCompleted: tempQuizzes,
          questionsAttempted: tempAttempted,
          streak: streakInfo.streak,
          perfectScores: tempPerfect,
          unlockedBadges: profile?.unlockedBadges ?? [],
        },
        nextAttempts
      );

      let levelUp: LevelUpEvent | null = null;
      if (nextLevelInfo.current.level > prevLevel || newlyUnlocked.length > 0) {
        levelUp = {
          level: nextLevelInfo.current.level,
          title: nextLevelInfo.current.title,
          badges: newlyUnlocked,
        };
        setLevelUpEvent(levelUp);
      }

      if (profile && user) {
        const weekKey = getWeekKey();
        const updatedProfile: UserProfile = {
          ...profile,
          totalXp: nextTotalXp,
          weeklyXp:
            profile.weeklyXpResetKey === weekKey
              ? profile.weeklyXp + xpResult.totalXp
              : xpResult.totalXp,
          weeklyXpResetKey: weekKey,
          level: nextLevelInfo.current.level,
          streak: streakInfo.streak,
          lastActiveDate: todayKey,
          quizzesCompleted: profile.quizzesCompleted + 1,
          questionsAttempted: profile.questionsAttempted + params.totalQuestions,
          correctAnswers: profile.correctAnswers + params.correctCount,
          perfectScores: profile.perfectScores + (xpResult.isPerfect ? 1 : 0),
          totalStudyMinutes:
            profile.totalStudyMinutes + Math.max(1, Math.round(params.durationSeconds / 60)),
          unlockedBadges: Array.from(
            new Set([...profile.unlockedBadges, ...newlyUnlocked.map((b) => b.id)])
          ),
          updatedAt: new Date().toISOString(),
        };
        setProfile(updatedProfile);
        await saveUserProfile(updatedProfile).catch(() => undefined);
        await syncLeaderboardEntry(updatedProfile).catch(() => undefined);
      }

      pushActivity(
        params.isDailyChallenge ? 'daily' : 'quiz',
        `${params.isDailyChallenge ? 'Daily Challenge' : params.subjectName}: ${params.correctCount}/${params.totalQuestions} (${accuracy}%)`,
        xpResult.totalXp
      );

      return { xpAwarded: xpResult.totalXp, isDuplicateSet, levelUp };
    },
    [attempts, profile, user, pushActivity]
  );

  const saveFlashcards = useCallback(
    async (setItem: FlashcardSet) => {
      const normalized: FlashcardSet = {
        ...setItem,
        ownerId: user?.uid || 'guest',
        learnedCount: setItem.cards.filter((c) => c.status === 'learned').length,
        revisionCount: setItem.cards.filter((c) => c.status === 'revision').length,
        updatedAt: new Date().toISOString(),
      };
      setFlashcardSets((prev) => {
        const exists = prev.some((s) => s.id === normalized.id);
        return exists
          ? prev.map((s) => (s.id === normalized.id ? normalized : s))
          : [normalized, ...prev];
      });
      if (user) {
        saveFlashcardSet(user.uid, normalized).catch(() => undefined);
        if (profile) {
          const totalLearned = [
            normalized,
            ...flashcardSets.filter((s) => s.id !== normalized.id),
          ].reduce((sum, s) => sum + s.learnedCount, 0);
          if (totalLearned !== profile.cardsLearned) {
            const updated = { ...profile, cardsLearned: totalLearned, updatedAt: new Date().toISOString() };
            setProfile(updated);
            saveUserProfile(updated).catch(() => undefined);
          }
        }
      }
    },
    [user, profile, flashcardSets]
  );

  const openAuthModal = useCallback(
    (message?: string, action?: PendingAuthAction) => {
      setAuthModalMessage(
        message ||
          'Unlock AI-powered learning. Sign in to ask questions and explore your documents.'
      );
      setPendingAction(action ?? null);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signInGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
    notify('Signed in with Google.', 'success');
  }, [notify]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      notify('Welcome back to AI StudyMate.', 'success');
    },
    [notify]
  );

  const signUpEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const trimmedName = name.trim();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName });
        const nextProfile = makeDefaultProfile(
          { ...cred.user, displayName: trimmedName } as User,
          guestThemeRef.current,
          guestLanguageRef.current
        );
        setProfile(nextProfile);
        await saveUserProfile(nextProfile).catch(() => undefined);
        await syncLeaderboardEntry(nextProfile).catch(() => undefined);
      }
      notify('Account created successfully.', 'success');
    },
    [notify]
  );

  const resetPassword = useCallback(
    async (email: string) => {
      await sendPasswordResetEmail(auth, email.trim());
      notify('Password reset email sent. Check your inbox.', 'success');
    },
    [notify]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    const freshGuest = loadGuestSnapshot();
    setProfile(null);
    setDocuments(freshGuest.documents);
    setActiveDocId(freshGuest.documents[0]?.id ?? null);
    setAttempts(freshGuest.attempts);
    setSeenQuestionIds(freshGuest.seenQuestionIds);
    setFlashcardSets(freshGuest.flashcardSets);
    setActivities(freshGuest.activities);
    setDailyRecords(freshGuest.dailyRecords);
    notify('Signed out.', 'info');
  }, [notify]);

  const updateUserSettings = useCallback(
    async (
      patch: Partial<
        Pick<
          UserProfile,
          | 'displayName'
          | 'notificationsEnabled'
          | 'showOnLeaderboard'
          | 'selectedSubjects'
          | 'preferredLanguage'
          | 'theme'
        >
      >
    ) => {
      if (patch.theme) setGuestTheme(patch.theme);
      if (patch.preferredLanguage) setGuestLanguage(patch.preferredLanguage);
      if (!profile || !user) return;
      const updated: UserProfile = {
        ...profile,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      setProfile(updated);
      await saveUserProfile(updated);
      await syncLeaderboardEntry(updated);
      notify('Settings saved.', 'success');
    },
    [profile, user, notify]
  );

  const deleteAccount = useCallback(async () => {
    if (!user) return;
    await deleteAllUserRecords(user.uid);
    await deleteUser(user);
    setProfile(null);
    setDocuments([]);
    setAttempts([]);
    setFlashcardSets([]);
    setActivities([]);
    setDailyRecords([]);
    notify('Account and cloud data removed.', 'info');
  }, [user, notify]);

  const stats = useMemo(() => {
    const totalXp = profile ? profile.totalXp : attempts.reduce((s, a) => s + a.xpEarned, 0);
    const weeklyXp = profile ? profile.weeklyXp : attempts.reduce((s, a) => s + a.xpEarned, 0);
    const quizzesCompleted = profile ? profile.quizzesCompleted : attempts.length;
    const questionsAttempted = profile
      ? profile.questionsAttempted
      : attempts.reduce((s, a) => s + a.totalQuestions, 0);
    const correctAnswers = profile
      ? profile.correctAnswers
      : attempts.reduce((s, a) => s + a.correctCount, 0);
    const perfectScores = profile
      ? profile.perfectScores
      : attempts.filter((a) => a.isPerfect).length;
    const totalStudyMinutes = profile
      ? profile.totalStudyMinutes
      : attempts.reduce((s, a) => s + Math.max(1, Math.round(a.durationSeconds / 60)), 0);
    const cardsLearned = profile
      ? profile.cardsLearned
      : flashcardSets.reduce((s, f) => s + f.learnedCount, 0);
    const streak = profile ? profile.streak : dailyRecords.length > 0 ? 1 : 0;
    const levelInfo = getLevelForXp(totalXp);
    const unlockedBadges = profile
      ? profile.unlockedBadges
      : evaluateUnlockedBadges(
          { quizzesCompleted, questionsAttempted, streak, perfectScores, unlockedBadges: [] },
          attempts
        ).map((b) => b.id);

    return {
      totalXp,
      weeklyXp,
      level: levelInfo.current.level,
      levelTitle: levelInfo.current.title,
      levelProgress: levelInfo.progressPercent,
      xpToNext: levelInfo.xpForNextLevel,
      streak,
      quizzesCompleted,
      questionsAttempted,
      correctAnswers,
      accuracy:
        questionsAttempted > 0 ? Math.round((correctAnswers / questionsAttempted) * 100) : 0,
      perfectScores,
      totalStudyMinutes,
      cardsLearned,
      unlockedBadges,
    };
  }, [profile, attempts, flashcardSets, dailyRecords]);

  return (
    <AppContext.Provider
      value={{
        view,
        setView,
        authReady,
        user,
        profile,
        guestTheme,
        theme,
        toggleTheme,
        preferredLanguage,
        setPreferredLanguage,
        documents,
        activeDocId,
        setActiveDocId,
        activeDocTab,
        setActiveDocTab,
        addDocument,
        deleteDocument,
        saveSummaryForDoc,
        appendChatMessage,
        attempts,
        seenQuestionIds,
        recordQuizCompletion,
        flashcardSets,
        saveFlashcards,
        activities,
        dailyRecords,
        quizPreset,
        launchQuizPreset: (preset) => {
          setQuizPreset(preset);
          setView('quizzes');
        },
        clearQuizPreset: () => setQuizPreset(null),
        authModalOpen,
        authModalMessage,
        openAuthModal,
        closeAuthModal,
        signInGoogle,
        signInEmail,
        signUpEmail,
        resetPassword,
        logout,
        updateUserSettings,
        deleteAccount,
        pendingChatQuestion,
        clearPendingChatQuestion: () => setPendingChatQuestion(null),
        levelUpEvent,
        dismissLevelUp: () => setLevelUpEvent(null),
        toasts,
        notify,
        dismissToast,
        stats,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
