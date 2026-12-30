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
  AnswerKey,
  AppNotification,
  AppView,
  Assignment,
  AssignmentEvaluation,
  AssignmentSubmission,
  BadgeDefinition,
  ChatMessage,
  ClassRoom,
  DailyChallengeRecord,
  DifficultyLevel,
  DocumentSummary,
  FlashcardSet,
  LanguageOption,
  LearningEnrollment,
  NoteItem,
  QuizAttempt,
  StudyDocument,
  StudyPlannerData,
  TutorChatSession,
  UserProfile,
  UserRole,
  YouTubeStudyItem,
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
import {
  deleteAssignment as deleteAssignmentRemote,
  deleteClassRoom as deleteClassRemote,
  deleteUserSubdoc,
  fetchAssignmentsForClasses,
  fetchClassesForUser,
  fetchEvaluationsForUser,
  fetchStudyPlanner,
  fetchSubmissionsForUser,
  fetchTeacherAnswerKeys,
  fetchUserSubcollection,
  findClassByJoinCode,
  loadPlatformGuestData,
  makeDefaultPlanner,
  saveAnswerKey as saveAnswerKeyRemote,
  saveAssignment as saveAssignmentRemote,
  saveClassRoom as saveClassRemote,
  saveEvaluation as saveEvaluationRemote,
  savePlatformGuestData,
  saveStudyPlanner as saveStudyPlannerRemote,
  saveSubmission as saveSubmissionRemote,
  saveUserSubdoc,
} from '../services/platformStorage';
import {
  resolveViewFromHash,
  shouldNavigateAfterExplicitAuth,
} from '../utils/authRedirect';

export interface ToastNotice {
  id: string;
  title: string;
  kind: 'info' | 'success' | 'warning' | 'error';
}

export interface QuizLaunchPreset {
  subjectId: string;
  topic?: string;
  difficulty?: DifficultyLevel;
  youtubeSourceId?: string;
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

function readInitialViewFromHash(): AppView {
  try {
    return resolveViewFromHash(window.location.hash);
  } catch {
    return 'landing';
  }
}

const SIDEBAR_COLLAPSED_KEY = 'studymate_sidebar_collapsed_v1';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface AppContextValue {
  view: AppView;
  setView: (v: AppView) => void;
  navHistory: AppView[];
  canGoBack: boolean;
  goBack: () => void;
  breadcrumbs: BreadcrumbItem[] | null;
  setBreadcrumbs: (items: BreadcrumbItem[] | null) => void;
  setSubBackHandler: (fn: (() => boolean) | null) => void;
  setUnsavedGuard: (fn: (() => string | null) | null) => void;
  unsavedPrompt: string | null;
  confirmDiscardUnsaved: () => void;
  cancelDiscardUnsaved: () => void;
  sidebarCollapsed: boolean;
  toggleSidebarCollapsed: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;

  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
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

  // New platform data & actions
  enrollments: LearningEnrollment[];
  saveEnrollment: (item: LearningEnrollment) => Promise<void>;

  youtubeItems: YouTubeStudyItem[];
  saveYouTubeItem: (item: YouTubeStudyItem) => Promise<void>;
  deleteYouTubeItem: (id: string) => Promise<void>;

  tutorSessions: TutorChatSession[];
  saveTutorSession: (session: TutorChatSession) => Promise<void>;
  deleteTutorSession: (id: string) => Promise<void>;

  notes: NoteItem[];
  saveNote: (note: NoteItem) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;

  planner: StudyPlannerData;
  updatePlanner: (next: StudyPlannerData) => Promise<void>;

  notifications: AppNotification[];
  unreadNotificationsCount: number;
  pushNotification: (item: Omit<AppNotification, 'id' | 'ownerId' | 'read' | 'createdAt'>) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  classes: ClassRoom[];
  saveClass: (room: ClassRoom) => Promise<void>;
  removeClass: (classId: string) => Promise<void>;
  joinClassByCode: (code: string) => Promise<{ ok: boolean; message: string; classRoom?: ClassRoom }>;

  assignments: Assignment[];
  saveAssignmentItem: (item: Assignment) => Promise<void>;
  removeAssignmentItem: (assignmentId: string) => Promise<void>;

  answerKeys: AnswerKey[];
  saveAnswerKeyItem: (key: AnswerKey) => Promise<void>;

  submissions: AssignmentSubmission[];
  saveSubmissionItem: (sub: AssignmentSubmission) => Promise<void>;

  evaluations: AssignmentEvaluation[];
  saveEvaluationItem: (ev: AssignmentEvaluation) => Promise<void>;

  quizPreset: QuizLaunchPreset | null;
  launchQuizPreset: (preset: QuizLaunchPreset) => void;
  clearQuizPreset: () => void;

  authModalOpen: boolean;
  authModalMessage: string;
  authModalInitialMode: 'login' | 'signup';
  openAuthModal: (message?: string, pendingAction?: PendingAuthAction, mode?: 'login' | 'signup') => void;
  closeAuthModal: () => void;
  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserSettings: (
    patch: Partial<
      Pick<
        UserProfile,
        | 'displayName'
        | 'role'
        | 'dailyGoalMinutes'
        | 'notificationsEnabled'
        | 'showOnLeaderboard'
        | 'selectedSubjects'
        | 'preferredLanguage'
        | 'theme'
      >
    >
  ) => Promise<void>;
  deleteAccount: () => Promise<void>;

  pendingChatQuestion: string | null;
  clearPendingChatQuestion: () => void;

  levelUpEvent: LevelUpEvent | null;
  dismissLevelUp: () => void;

  toasts: ToastNotice[];
  notify: (title: string, kind?: ToastNotice['kind']) => void;
  dismissToast: (id: string) => void;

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
    role: 'student',
    dailyGoalMinutes: 45,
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
  const platformGuestInit = useMemo(() => loadPlatformGuestData(), []);

  const [view, setViewState] = useState<AppView>(() => readInitialViewFromHash());
  const [navHistory, setNavHistory] = useState<AppView[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[] | null>(null);
  const subBackHandlerRef = useRef<(() => boolean) | null>(null);
  const setSubBackHandler = useCallback((fn: (() => boolean) | null) => {
    subBackHandlerRef.current = fn;
  }, []);
  const unsavedGuardRef = useRef<(() => string | null) | null>(null);
  const pendingNavActionRef = useRef<(() => void) | null>(null);
  const [unsavedPrompt, setUnsavedPrompt] = useState<string | null>(null);
  const setUnsavedGuard = useCallback((fn: (() => string | null) | null) => {
    unsavedGuardRef.current = fn;
  }, []);
  const runWithUnsavedGuard = useCallback((action: () => void) => {
    const message = unsavedGuardRef.current?.() ?? null;
    if (message) {
      pendingNavActionRef.current = action;
      setUnsavedPrompt(message);
      return;
    }
    action();
  }, []);
  const confirmDiscardUnsaved = useCallback(() => {
    const fn = pendingNavActionRef.current;
    pendingNavActionRef.current = null;
    unsavedGuardRef.current = null;
    setUnsavedPrompt(null);
    fn?.();
  }, []);
  const cancelDiscardUnsaved = useCallback(() => {
    pendingNavActionRef.current = null;
    setUnsavedPrompt(null);
  }, []);
  const viewRef = useRef<AppView>(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [guestRole, setGuestRole] = useState<UserRole>('student');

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

  // New platform collections
  const [enrollments, setEnrollments] = useState<LearningEnrollment[]>(platformGuestInit.enrollments);
  const [youtubeItems, setYouTubeItems] = useState<YouTubeStudyItem[]>(platformGuestInit.youtubeItems);
  const [tutorSessions, setTutorSessions] = useState<TutorChatSession[]>(platformGuestInit.tutorSessions);
  const [notes, setNotes] = useState<NoteItem[]>(platformGuestInit.notes);
  const [planner, setPlanner] = useState<StudyPlannerData>(platformGuestInit.planner);
  const [notifications, setNotifications] = useState<AppNotification[]>(platformGuestInit.notifications);
  const [classes, setClasses] = useState<ClassRoom[]>(platformGuestInit.classes);
  const [assignments, setAssignments] = useState<Assignment[]>(platformGuestInit.assignments);
  const [answerKeys, setAnswerKeys] = useState<AnswerKey[]>(platformGuestInit.answerKeys);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>(platformGuestInit.submissions);
  const [evaluations, setEvaluations] = useState<AssignmentEvaluation[]>(platformGuestInit.evaluations);

  const [quizPreset, setQuizPreset] = useState<QuizLaunchPreset | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalInitialMode, setAuthModalInitialMode] = useState<'login' | 'signup'>('login');
  const [authModalMessage, setAuthModalMessage] = useState(
    'Sign in to sync documents, assignments, YouTube notes, and AI tutoring across devices.'
  );
  const [pendingAction, setPendingAction] = useState<PendingAuthAction | null>(null);
  const explicitAuthPendingRef = useRef(false);
  const [pendingChatQuestion, setPendingChatQuestion] = useState<string | null>(null);
  const [levelUpEvent, setLevelUpEvent] = useState<LevelUpEvent | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const theme: 'light' | 'dark' = profile?.theme ?? guestTheme;
  const preferredLanguage: LanguageOption = profile?.preferredLanguage ?? guestLanguage;
  const role: UserRole = profile?.role ?? guestRole;

  const setView = useCallback((next: AppView) => {
    const prev = viewRef.current;
    if (next === prev) {
      setMobileNavOpen(false);
      return;
    }
    runWithUnsavedGuard(() => {
      setNavHistory((hist) => [...hist.slice(-24), viewRef.current]);
      setBreadcrumbs(null);
      subBackHandlerRef.current = null;
      setViewState(next);
      setMobileNavOpen(false);
      try {
        const targetHash = `#/${next}`;
        if (window.location.hash !== targetHash) {
          window.history.pushState({ view: next }, '', targetHash);
        }
      } catch {
        // ignore
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, [runWithUnsavedGuard]);

  const goBack = useCallback(() => {
    if (subBackHandlerRef.current && subBackHandlerRef.current()) {
      return;
    }
    runWithUnsavedGuard(() => {
      setNavHistory((hist) => {
        if (hist.length > 0) {
          const prev = hist[hist.length - 1];
          setBreadcrumbs(null);
          subBackHandlerRef.current = null;
          setViewState(prev);
          try {
            window.history.replaceState({ view: prev }, '', `#/${prev}`);
          } catch {
            // ignore
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return hist.slice(0, -1);
        }
        if (viewRef.current !== 'dashboard') {
          setBreadcrumbs(null);
          subBackHandlerRef.current = null;
          setViewState('dashboard');
          try {
            window.history.replaceState({ view: 'dashboard' }, '', '#/dashboard');
          } catch {
            // ignore
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return [];
      });
    });
  }, [runWithUnsavedGuard]);

  const canGoBack = view !== 'dashboard' || navHistory.length > 0;

  useEffect(() => {
    const onHashOrPop = () => {
      const parsed = readInitialViewFromHash();
      if (parsed !== viewRef.current) {
        setBreadcrumbs(null);
        subBackHandlerRef.current = null;
        setViewState(parsed);
      }
    };
    window.addEventListener('hashchange', onHashOrPop);
    window.addEventListener('popstate', onHashOrPop);
    return () => {
      window.removeEventListener('hashchange', onHashOrPop);
      window.removeEventListener('popstate', onHashOrPop);
    };
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Refs avoid stale closures inside onAuthStateChanged
  const docsRef = useRef(documents);
  const guestThemeRef = useRef(guestTheme);
  const guestLanguageRef = useRef(guestLanguage);
  useEffect(() => { docsRef.current = documents; }, [documents]);
  useEffect(() => { guestThemeRef.current = guestTheme; }, [guestTheme]);
  useEffect(() => { guestLanguageRef.current = guestLanguage; }, [guestLanguage]);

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
      metaTheme.setAttribute('content', theme === 'dark' ? '#0B1B2E' : '#F8FCFF');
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

  useEffect(() => {
    if (!authReady || user) return;
    savePlatformGuestData({
      enrollments,
      youtubeItems,
      tutorSessions,
      notes,
      planner,
      notifications,
      classes,
      assignments,
      answerKeys,
      submissions,
      evaluations,
    });
  }, [
    authReady,
    user,
    enrollments,
    youtubeItems,
    tutorSessions,
    notes,
    planner,
    notifications,
    classes,
    assignments,
    answerKeys,
    submissions,
    evaluations,
  ]);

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

        const [
          remoteDocs,
          remoteAttempts,
          remoteCards,
          remoteActs,
          remoteDaily,
          remoteEnrollments,
          remoteYT,
          remoteTutor,
          remoteNotes,
          remotePlanner,
          remoteNotifs,
          remoteClasses,
          remoteKeys,
          remoteEvals,
        ] = await Promise.all([
          fetchUserDocuments(nextUser.uid),
          fetchQuizAttempts(nextUser.uid),
          fetchFlashcardSets(nextUser.uid),
          fetchActivities(nextUser.uid),
          fetchDailyChallenges(nextUser.uid),
          fetchUserSubcollection<LearningEnrollment>(nextUser.uid, 'learningEnrollments', 60),
          fetchUserSubcollection<YouTubeStudyItem>(nextUser.uid, 'youtubeTranscripts', 30),
          fetchUserSubcollection<TutorChatSession>(nextUser.uid, 'tutorChats', 30),
          fetchUserSubcollection<NoteItem>(nextUser.uid, 'notes', 80),
          fetchStudyPlanner(nextUser.uid),
          fetchUserSubcollection<AppNotification>(nextUser.uid, 'notifications', 50),
          fetchClassesForUser(nextUser.uid),
          fetchTeacherAnswerKeys(nextUser.uid),
          fetchEvaluationsForUser(nextUser.uid),
        ]);

        const classIds = remoteClasses.map((c) => c.id);
        const remoteAssignments = await fetchAssignmentsForClasses(nextUser.uid, classIds);
        const taughtAssignmentIds = remoteAssignments
          .filter((a) => a.teacherId === nextUser.uid)
          .map((a) => a.id);
        const remoteSubs = await fetchSubmissionsForUser(nextUser.uid, taughtAssignmentIds);

        // Preserve guest-uploaded PDFs across sign-in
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

        setEnrollments(remoteEnrollments);
        setYouTubeItems(remoteYT.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
        setTutorSessions(remoteTutor.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
        setNotes(remoteNotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
        setPlanner(remotePlanner);
        setNotifications(remoteNotifs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        setClasses(remoteClasses);
        setAssignments(remoteAssignments.sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
        setAnswerKeys(remoteKeys);
        setSubmissions(remoteSubs);
        setEvaluations(remoteEvals);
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

  useEffect(() => {
    if (!authReady || !user) return;
    if (pendingAction) {
      if (pendingAction.type === 'ask_ai') {
        setActiveDocId(pendingAction.docId);
        setActiveDocTab('chat');
        setView('documents');
        if (pendingAction.question) {
          setPendingChatQuestion(pendingAction.question);
        }
      }
      explicitAuthPendingRef.current = false;
      setPendingAction(null);
      setAuthModalOpen(false);
    } else if (explicitAuthPendingRef.current) {
      const shouldEnterDashboard = shouldNavigateAfterExplicitAuth({
        hasUser: true,
        explicitAuthPending: explicitAuthPendingRef.current,
        currentView: viewRef.current,
      });
      explicitAuthPendingRef.current = false;
      setAuthModalOpen(false);
      if (shouldEnterDashboard) {
        setView('dashboard');
      }
    }
  }, [authReady, user, pendingAction, setView]);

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
      setActivities((prev) => [entry, ...prev].slice(0, 50));
      if (user) {
        saveActivity(user.uid, entry).catch(() => undefined);
      }
    },
    [user]
  );

  const pushNotification = useCallback(
    async (item: Omit<AppNotification, 'id' | 'ownerId' | 'read' | 'createdAt'>) => {
      const notif: AppNotification = {
        ...item,
        id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: user?.uid || 'guest',
        read: false,
        createdAt: new Date().toISOString(),
      };
      setNotifications((prev) => [notif, ...prev].slice(0, 50));
      if (user) {
        saveUserSubdoc(user.uid, 'notifications', notif.id, notif as unknown as Record<string, unknown>).catch(() => undefined);
      }
    },
    [user]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      let updatedItem: AppNotification | null = null;
      setNotifications((prev) =>
        prev.map((n) => {
          if (n.id === id) {
            updatedItem = { ...n, read: true };
            return updatedItem;
          }
          return n;
        })
      );
      if (user && updatedItem) {
        saveUserSubdoc(user.uid, 'notifications', id, updatedItem as unknown as Record<string, unknown>).catch(() => undefined);
      }
    },
    [user]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const nextList = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(nextList);
    if (user) {
      for (const n of notifications.filter((x) => !x.read)) {
        saveUserSubdoc(user.uid, 'notifications', n.id, { ...n, read: true } as unknown as Record<string, unknown>).catch(() => undefined);
      }
    }
  }, [notifications, user]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // --- Documents ---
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

  // --- Quizzes & Gamification ---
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
        pushNotification({
          kind: 'achievement',
          title: newlyUnlocked.length > 0 ? `Unlocked: ${newlyUnlocked[0].title}` : `Reached Level ${nextLevelInfo.current.level}!`,
          body: `You are now ${nextLevelInfo.current.title} with ${nextTotalXp.toLocaleString()} XP.`,
          targetView: 'achievements',
        });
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
    [attempts, profile, user, pushActivity, pushNotification]
  );

  // --- Flashcards ---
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

  // --- Enrollments ---
  const saveEnrollment = useCallback(
    async (item: LearningEnrollment) => {
      const normalized = { ...item, ownerId: user?.uid || 'guest', updatedAt: new Date().toISOString() };
      setEnrollments((prev) => {
        const exists = prev.some((e) => e.id === normalized.id);
        return exists ? prev.map((e) => (e.id === normalized.id ? normalized : e)) : [normalized, ...prev];
      });
      if (user) {
        saveUserSubdoc(user.uid, 'learningEnrollments', normalized.id, normalized as unknown as Record<string, unknown>).catch(() => undefined);
      }
    },
    [user]
  );

  // --- YouTube ---
  const saveYouTubeItem = useCallback(
    async (item: YouTubeStudyItem) => {
      const normalized = { ...item, ownerId: user?.uid || 'guest', updatedAt: new Date().toISOString() };
      setYouTubeItems((prev) => {
        const exists = prev.some((y) => y.id === normalized.id);
        return exists ? prev.map((y) => (y.id === normalized.id ? normalized : y)) : [normalized, ...prev];
      });
      if (user) {
        saveUserSubdoc(user.uid, 'youtubeTranscripts', normalized.id, {
          ...normalized,
          segments: normalized.segments.slice(0, 350),
        } as unknown as Record<string, unknown>).catch(() => undefined);
      }
      pushActivity('youtube', `Studied video: ${normalized.title}`, 0);
    },
    [user, pushActivity]
  );

  const deleteYouTubeItem = useCallback(
    async (id: string) => {
      setYouTubeItems((prev) => prev.filter((y) => y.id !== id));
      if (user) {
        deleteUserSubdoc(user.uid, 'youtubeTranscripts', id).catch(() => undefined);
      }
      notify('Video study material removed.', 'info');
    },
    [user, notify]
  );

  // --- AI Tutor ---
  const saveTutorSession = useCallback(
    async (session: TutorChatSession) => {
      const normalized = { ...session, ownerId: user?.uid || 'guest', updatedAt: new Date().toISOString() };
      setTutorSessions((prev) => {
        const exists = prev.some((t) => t.id === normalized.id);
        return exists ? prev.map((t) => (t.id === normalized.id ? normalized : t)) : [normalized, ...prev];
      });
      if (user) {
        saveUserSubdoc(user.uid, 'tutorChats', normalized.id, {
          ...normalized,
          messages: normalized.messages.slice(-40),
        } as unknown as Record<string, unknown>).catch(() => undefined);
      }
    },
    [user]
  );

  const deleteTutorSession = useCallback(
    async (id: string) => {
      setTutorSessions((prev) => prev.filter((t) => t.id !== id));
      if (user) {
        deleteUserSubdoc(user.uid, 'tutorChats', id).catch(() => undefined);
      }
    },
    [user]
  );

  // --- Notes ---
  const saveNote = useCallback(
    async (note: NoteItem) => {
      const normalized = { ...note, ownerId: user?.uid || 'guest', updatedAt: new Date().toISOString() };
      setNotes((prev) => {
        const exists = prev.some((n) => n.id === normalized.id);
        return exists ? prev.map((n) => (n.id === normalized.id ? normalized : n)) : [normalized, ...prev];
      });
      if (user) {
        saveUserSubdoc(user.uid, 'notes', normalized.id, normalized as unknown as Record<string, unknown>).catch(() => undefined);
      }
    },
    [user]
  );

  const deleteNote = useCallback(
    async (id: string) => {
      setNotes((prev) => prev.filter((n) => n.id !== id));
      if (user) {
        deleteUserSubdoc(user.uid, 'notes', id).catch(() => undefined);
      }
      notify('Note deleted.', 'info');
    },
    [user, notify]
  );

  // --- Planner ---
  const updatePlanner = useCallback(
    async (next: StudyPlannerData) => {
      const normalized: StudyPlannerData = {
        ...next,
        ownerId: user?.uid || 'guest',
        updatedAt: new Date().toISOString(),
      };
      setPlanner(normalized);
      if (user) {
        saveStudyPlannerRemote(user.uid, normalized).catch(() => undefined);
      }
    },
    [user]
  );

  // --- Classes, Assignments, Answer Keys, Submissions, Evaluations ---
  const saveClass = useCallback(
    async (room: ClassRoom) => {
      const normalized = { ...room, updatedAt: new Date().toISOString() };
      setClasses((prev) => {
        const exists = prev.some((c) => c.id === normalized.id);
        return exists ? prev.map((c) => (c.id === normalized.id ? normalized : c)) : [normalized, ...prev];
      });
      if (user) {
        await saveClassRemote(normalized).catch(() => notify('Saved locally; cloud sync will retry.', 'warning'));
      }
    },
    [user, notify]
  );

  const removeClass = useCallback(
    async (classId: string) => {
      setClasses((prev) => prev.filter((c) => c.id !== classId));
      setAssignments((prev) => prev.filter((a) => a.classId !== classId));
      if (user) {
        await deleteClassRemote(classId).catch(() => undefined);
      }
      notify('Class removed.', 'info');
    },
    [user, notify]
  );

  const joinClassByCode = useCallback(
    async (code: string) => {
      const normalizedCode = code.trim().toUpperCase();
      if (!normalizedCode) return { ok: false, message: 'Enter a valid class join code.' };
      const localMatch = classes.find((c) => c.joinCode.toUpperCase() === normalizedCode);
      const uid = user?.uid || 'guest';
      const displayName = profile?.displayName || user?.displayName || 'Student';

      let target = localMatch ?? (user ? await findClassByJoinCode(normalizedCode) : null);
      if (!target) {
        return { ok: false, message: `No class found with code "${normalizedCode}". Check with your teacher.` };
      }
      if (target.studentIds.includes(uid)) {
        return { ok: true, message: `You are already enrolled in "${target.name}".`, classRoom: target };
      }
      const updated: ClassRoom = {
        ...target,
        studentIds: [...target.studentIds, uid],
        studentNames: { ...(target.studentNames ?? {}), [uid]: displayName },
        updatedAt: new Date().toISOString(),
      };
      setClasses((prev) => {
        const exists = prev.some((c) => c.id === updated.id);
        return exists ? prev.map((c) => (c.id === updated.id ? updated : c)) : [updated, ...prev];
      });
      if (user) {
        await saveClassRemote(updated).catch(() => undefined);
        const classAssignments = await fetchAssignmentsForClasses(user.uid, [updated.id]);
        setAssignments((prev) => {
          const map = new Map(prev.map((a) => [a.id, a]));
          for (const a of classAssignments) map.set(a.id, a);
          return Array.from(map.values()).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        });
      }
      pushNotification({
        kind: 'assignment',
        title: `Joined ${updated.name}`,
        body: `You are now enrolled in ${updated.subject}. Check your Assignments tab.`,
        targetView: 'assignments',
      });
      return { ok: true, message: `Joined "${updated.name}"!`, classRoom: updated };
    },
    [classes, user, profile, pushNotification]
  );

  const saveAssignmentItem = useCallback(
    async (item: Assignment) => {
      const normalized = { ...item, updatedAt: new Date().toISOString() };
      setAssignments((prev) => {
        const exists = prev.some((a) => a.id === normalized.id);
        const list = exists ? prev.map((a) => (a.id === normalized.id ? normalized : a)) : [normalized, ...prev];
        return list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      });
      if (user) {
        await saveAssignmentRemote(normalized).catch(() => notify('Assignment saved locally; cloud sync pending.', 'warning'));
      }
    },
    [user, notify]
  );

  const removeAssignmentItem = useCallback(
    async (assignmentId: string) => {
      setAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
      if (user) {
        await deleteAssignmentRemote(assignmentId).catch(() => undefined);
      }
      notify('Assignment deleted.', 'info');
    },
    [user, notify]
  );

  const saveAnswerKeyItem = useCallback(
    async (key: AnswerKey) => {
      const normalized = { ...key, updatedAt: new Date().toISOString() };
      setAnswerKeys((prev) => {
        const exists = prev.some((k) => k.id === normalized.id);
        return exists ? prev.map((k) => (k.id === normalized.id ? normalized : k)) : [normalized, ...prev];
      });
      if (user) {
        await saveAnswerKeyRemote(normalized).catch(() => notify('Answer key saved locally; cloud sync pending.', 'warning'));
      }
    },
    [user, notify]
  );

  const saveSubmissionItem = useCallback(
    async (sub: AssignmentSubmission) => {
      const normalized = { ...sub, updatedAt: new Date().toISOString() };
      setSubmissions((prev) => {
        const exists = prev.some((s) => s.id === normalized.id);
        return exists ? prev.map((s) => (s.id === normalized.id ? normalized : s)) : [normalized, ...prev];
      });
      if (user) {
        await saveSubmissionRemote(normalized).catch(() => notify('Submission saved locally; cloud sync pending.', 'warning'));
      }
      if (normalized.status === 'submitted') {
        pushActivity('assignment', `Submitted assignment (${normalized.attemptNumber > 1 ? `Attempt ${normalized.attemptNumber}` : 'Submitted'})`, 0);
      }
    },
    [user, notify, pushActivity]
  );

  const saveEvaluationItem = useCallback(
    async (ev: AssignmentEvaluation) => {
      const normalized = { ...ev, updatedAt: new Date().toISOString() };
      setEvaluations((prev) => {
        const exists = prev.some((e) => e.id === normalized.id);
        return exists ? prev.map((e) => (e.id === normalized.id ? normalized : e)) : [normalized, ...prev];
      });
      if (user) {
        await saveEvaluationRemote(normalized).catch(() => notify('Evaluation saved locally; cloud sync pending.', 'warning'));
      }
      if (normalized.status === 'approved_released') {
        pushNotification({
          kind: 'grade',
          title: 'Evaluation Released',
          body: `${normalized.studentName}: ${normalized.totalAwarded}/${normalized.totalMax} marks published.`,
          targetView: 'evaluation',
        });
      }
    },
    [user, notify, pushNotification]
  );

  // --- Auth ---
  const openAuthModal = useCallback(
    (message?: string, action?: PendingAuthAction, mode: 'login' | 'signup' = 'login') => {
      setAuthModalMessage(
        message || 'Sign in to sync documents, assignments, YouTube notes, and AI tutoring across devices.'
      );
      setAuthModalInitialMode(mode);
      setPendingAction(action ?? null);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signInGoogle = useCallback(async () => {
    explicitAuthPendingRef.current = true;
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in with Google.', 'success');
    } catch (err) {
      explicitAuthPendingRef.current = false;
      throw err;
    }
  }, [notify]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      explicitAuthPendingRef.current = true;
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        notify('Welcome back to AI StudyMate.', 'success');
      } catch (err) {
        explicitAuthPendingRef.current = false;
        throw err;
      }
    },
    [notify]
  );

  const signUpEmail = useCallback(
    async (name: string, email: string, password: string) => {
      explicitAuthPendingRef.current = true;
      try {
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
      } catch (err) {
        explicitAuthPendingRef.current = false;
        throw err;
      }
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
    explicitAuthPendingRef.current = false;
    await signOut(auth);
    const freshGuest = loadGuestSnapshot();
    const freshPlatform = loadPlatformGuestData();
    setProfile(null);
    setDocuments(freshGuest.documents);
    setActiveDocId(freshGuest.documents[0]?.id ?? null);
    setAttempts(freshGuest.attempts);
    setSeenQuestionIds(freshGuest.seenQuestionIds);
    setFlashcardSets(freshGuest.flashcardSets);
    setActivities(freshGuest.activities);
    setDailyRecords(freshGuest.dailyRecords);
    setEnrollments(freshPlatform.enrollments);
    setYouTubeItems(freshPlatform.youtubeItems);
    setTutorSessions(freshPlatform.tutorSessions);
    setNotes(freshPlatform.notes);
    setPlanner(freshPlatform.planner);
    setNotifications(freshPlatform.notifications);
    setClasses(freshPlatform.classes);
    setAssignments(freshPlatform.assignments);
    setAnswerKeys(freshPlatform.answerKeys);
    setSubmissions(freshPlatform.submissions);
    setEvaluations(freshPlatform.evaluations);
    unsavedGuardRef.current = null;
    pendingNavActionRef.current = null;
    subBackHandlerRef.current = null;
    setBreadcrumbs(null);
    setNavHistory([]);
    setMobileNavOpen(false);
    setViewState('landing');
    try {
      window.history.replaceState(
        { view: 'landing' },
        '',
        `${window.location.pathname}${window.location.search}`
      );
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notify('Signed out.', 'info');
  }, [notify]);

  const updateUserSettings = useCallback(
    async (
      patch: Partial<
        Pick<
          UserProfile,
          | 'displayName'
          | 'role'
          | 'dailyGoalMinutes'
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
      if (patch.role) setGuestRole(patch.role);
      if (!profile || !user) {
        if (patch.role) notify(`Workspace mode set to ${patch.role}.`, 'info');
        return;
      }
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
    setEnrollments([]);
    setYouTubeItems([]);
    setTutorSessions([]);
    setNotes([]);
    setPlanner(makeDefaultPlanner('guest'));
    setNotifications([]);
    setClasses([]);
    setAssignments([]);
    setAnswerKeys([]);
    setSubmissions([]);
    setEvaluations([]);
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
        navHistory,
        canGoBack,
        goBack,
        breadcrumbs,
        setBreadcrumbs,
        setSubBackHandler,
        setUnsavedGuard,
        unsavedPrompt,
        confirmDiscardUnsaved,
        cancelDiscardUnsaved,
        sidebarCollapsed,
        toggleSidebarCollapsed,
        mobileNavOpen,
        setMobileNavOpen,
        notificationsOpen,
        setNotificationsOpen,
        authReady,
        user,
        profile,
        role,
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
        enrollments,
        saveEnrollment,
        youtubeItems,
        saveYouTubeItem,
        deleteYouTubeItem,
        tutorSessions,
        saveTutorSession,
        deleteTutorSession,
        notes,
        saveNote,
        deleteNote,
        planner,
        updatePlanner,
        notifications,
        unreadNotificationsCount,
        pushNotification,
        markNotificationRead,
        markAllNotificationsRead,
        classes,
        saveClass,
        removeClass,
        joinClassByCode,
        assignments,
        saveAssignmentItem,
        removeAssignmentItem,
        answerKeys,
        saveAnswerKeyItem,
        submissions,
        saveSubmissionItem,
        evaluations,
        saveEvaluationItem,
        quizPreset,
        launchQuizPreset: (preset) => {
          setQuizPreset(preset);
          setView('quizzes');
        },
        clearQuizPreset: () => setQuizPreset(null),
        authModalOpen,
        authModalMessage,
        authModalInitialMode,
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
