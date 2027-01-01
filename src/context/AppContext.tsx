import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, authPersistenceReady, googleProvider, testFirestoreConnection } from '../firebase';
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
  clearStoredSnapshot,
  loadGuestSnapshot,
  removeUserDocument,
  saveActivity,
  saveChatMessage,
  saveDailyChallengeRecord,
  saveDocumentSummary,
  saveFlashcardSet,
  saveGuestSnapshot,
  saveQuizAttempt,
  userCacheKey,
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
  platformUserCacheKey,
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
  decideGoogleSignInMethod,
  parsePendingGoogleAuth,
  PENDING_GOOGLE_AUTH_KEY,
  readSignInEnvironment,
  resolveViewFromHash,
  serializePendingGoogleAuth,
  shouldNavigateAfterExplicitAuth,
  type GoogleSignInMethod,
} from '../utils/authRedirect';
import { friendlyAuthError, shouldFallbackToRedirect } from '../utils/authErrors';
import {
  computeStreakFromDateKeys,
  latestDateKey,
  mergeById,
  mergeDailyRecords,
  mergePlanner,
  type GuestProfileSettings,
} from '../utils/persistence';
import {
  getStoredGuestRole,
  resolveEffectiveRole,
  setStoredGuestRole,
} from '../utils/userRole';
import {
  TEACHER_SESSION_EVENT,
  TEACHER_SESSION_KEY,
  isTeacherSessionUnlocked,
  lockTeacherSession,
  unlockTeacherSession,
  type TeacherGateResult,
} from '../utils/teacherGate';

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
  /** Guest profile name/goal/settings, persisted on this device. */
  guestProfile: GuestProfileSettings;
  /** Effective display name (cloud profile, else guest name, else ''). */
  displayName: string;
  /** Effective daily goal minutes (cloud profile, else guest setting). */
  dailyGoalMinutes: number;
  role: UserRole;
  /** True only after the demo teacher gate is unlocked on this device. */
  teacherUnlocked: boolean;
  /** Validate teacher credentials; on success persist session + teacher role. */
  unlockTeacher: (email: string, password: string) => Promise<TeacherGateResult>;
  /** Lock teacher mode (logout): clear session and return to Student. */
  lockTeacher: () => Promise<void>;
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
  authModalError: string;
  authModalInitialMode: 'login' | 'signup';
  openAuthModal: (message?: string, pendingAction?: PendingAuthAction, mode?: 'login' | 'signup') => void;
  closeAuthModal: () => void;
  signInGoogle: () => Promise<GoogleSignInMethod>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserSettings: (
    patch: Partial<
      Pick<
        UserProfile,
        | 'displayName'
        | 'avatarId'
        | 'role'
        | 'dailyGoalMinutes'
        | 'notificationsEnabled'
        | 'showOnLeaderboard'
        | 'selectedSubjects'
        | 'preferredLanguage'
        | 'theme'
      >
    >,
    options?: { silent?: boolean }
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

function makeDefaultProfile(
  user: User,
  theme: 'light' | 'dark',
  lang: LanguageOption,
  role: UserRole = 'student'
): UserProfile {
  const now = new Date().toISOString();
  return {
    uid: user.uid,
    displayName: user.displayName || user.email?.split('@')[0] || 'Student',
    email: user.email || '',
    photoURL: user.photoURL || '',
    // A guest who already picked Teacher keeps it on first sign-in.
    role,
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
  // Guest role is persisted (localStorage) so it survives reloads.
  const [guestRole, setGuestRole] = useState<UserRole>(() => getStoredGuestRole());
  // Teacher demo gate: session persisted in localStorage until locked.
  const [teacherUnlocked, setTeacherUnlocked] = useState<boolean>(() =>
    isTeacherSessionUnlocked()
  );
  useEffect(() => {
    const refresh = () => setTeacherUnlocked(isTeacherSessionUnlocked());
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === TEACHER_SESSION_KEY) refresh();
    };
    window.addEventListener(TEACHER_SESSION_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(TEACHER_SESSION_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const [guestProfile, setGuestProfile] = useState<GuestProfileSettings>(guestInit.profile);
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
  const [authModalError, setAuthModalError] = useState('');
  const explicitAuthPendingRef = useRef(false);
  const [pendingChatQuestion, setPendingChatQuestion] = useState<string | null>(null);
  const [levelUpEvent, setLevelUpEvent] = useState<LevelUpEvent | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const displayName =
    profile?.displayName?.trim() || user?.displayName?.trim() || guestProfile.displayName.trim();
  const dailyGoalMinutes = profile?.dailyGoalMinutes ?? guestProfile.dailyGoalMinutes;
  const theme: 'light' | 'dark' = profile?.theme ?? guestTheme;
  const preferredLanguage: LanguageOption = profile?.preferredLanguage ?? guestLanguage;
  // Teacher is effective only while the demo gate session is unlocked;
  // a stored teacher preference alone (or a locked session) stays Student.
  const storedRole: UserRole = resolveEffectiveRole(profile?.role, guestRole);
  const role: UserRole = storedRole === 'teacher' && teacherUnlocked ? 'teacher' : 'student';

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
  // Latest full workspace, for debounced/pagehide persistence + sign-in merge.
  const stateRef = useRef({
    user, profile, guestProfile, guestTheme, guestLanguage, guestRole,
    documents, attempts, flashcardSets, activities, dailyRecords, seenQuestionIds,
    enrollments, youtubeItems, tutorSessions, notes, planner, notifications,
    classes, assignments, answerKeys, submissions, evaluations,
  });
  stateRef.current = {
    user, profile, guestProfile, guestTheme, guestLanguage, guestRole,
    documents, attempts, flashcardSets, activities, dailyRecords, seenQuestionIds,
    enrollments, youtubeItems, tutorSessions, notes, planner, notifications,
    classes, assignments, answerKeys, submissions, evaluations,
  };
  // UID whose cloud/cache merge finished; before that, never overwrite the
  // per-account cache with the pre-hydration (guest) state.
  const hydratedUidRef = useRef<string | null>(null);
  const guestThemeRef = useRef(guestTheme);
  const guestLanguageRef = useRef(guestLanguage);
  const guestRoleRef = useRef(guestRole);
  useEffect(() => { docsRef.current = documents; }, [documents]);
  useEffect(() => { guestThemeRef.current = guestTheme; }, [guestTheme]);
  useEffect(() => { guestLanguageRef.current = guestLanguage; }, [guestLanguage]);
  useEffect(() => { guestRoleRef.current = guestRole; }, [guestRole]);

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

  // Persist the workspace locally on every change (debounced), for guests
  // AND signed-in users (per-account cache key, so sign-out returns to the
  // untouched guest workspace). Flush immediately on pagehide/tab-hide so
  // closing the app never loses the last edits. Quota-tiered pruning in
  // the storage services keeps this from failing silently when full.
  const persistNow = useCallback(() => {
    const s = stateRef.current;
    const snapshot = {
      documents: s.documents,
      attempts: s.attempts,
      flashcardSets: s.flashcardSets,
      activities: s.activities,
      dailyRecords: s.dailyRecords,
      seenQuestionIds: s.seenQuestionIds,
      theme: s.guestTheme,
      language: s.guestLanguage,
      profile: s.guestProfile,
      cachedProfile: s.user ? s.profile : null,
    };
    const platform = {
      enrollments: s.enrollments,
      youtubeItems: s.youtubeItems,
      tutorSessions: s.tutorSessions,
      notes: s.notes,
      planner: s.planner,
      notifications: s.notifications,
      classes: s.classes,
      assignments: s.assignments,
      answerKeys: s.answerKeys,
      submissions: s.submissions,
      evaluations: s.evaluations,
    };
    if (s.user) {
      if (hydratedUidRef.current !== s.user.uid) return;
      saveGuestSnapshot(snapshot, userCacheKey(s.user.uid));
      savePlatformGuestData(platform, platformUserCacheKey(s.user.uid));
    } else {
      saveGuestSnapshot(snapshot);
      savePlatformGuestData(platform);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(persistNow, 250);
    return () => window.clearTimeout(timer);
  }, [
    persistNow, authReady, user, profile, guestProfile, guestTheme, guestLanguage,
    documents, attempts, flashcardSets, activities, dailyRecords, seenQuestionIds,
    enrollments, youtubeItems, tutorSessions, notes, planner, notifications,
    classes, assignments, answerKeys, submissions, evaluations,
  ]);

  useEffect(() => {
    const flush = () => persistNow();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') persistNow();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [persistNow]);

  // Boot Firestore connection check & Auth listener
  useEffect(() => {
    testFirestoreConnection();

    // Returning from a Google redirect sign-in (mobile / installed PWA)?
    // The pending flag survives the full-page round-trip to Google; the
    // in-memory explicitAuthPendingRef alone would be lost on reload.
    let pendingGoogleAuth = null as ReturnType<typeof parsePendingGoogleAuth>;
    try {
      pendingGoogleAuth = parsePendingGoogleAuth(
        window.localStorage.getItem(PENDING_GOOGLE_AUTH_KEY)
      );
    } catch {
      pendingGoogleAuth = null;
    }
    const clearPendingGoogleAuth = () => {
      try {
        window.localStorage.removeItem(PENDING_GOOGLE_AUTH_KEY);
      } catch {
        // ignore
      }
    };
    if (pendingGoogleAuth) {
      explicitAuthPendingRef.current = true;
      if (pendingGoogleAuth.pendingAction) {
        setPendingAction(pendingGoogleAuth.pendingAction);
      }
    }
    authPersistenceReady
      .then(() => getRedirectResult(auth))
      .then((result) => {
        if (result?.user) {
          // Explicit sign-in just completed: land on the dashboard
          // (navigation effect also handles this once authReady flips;
          // direct setView covers the race where it already has).
          explicitAuthPendingRef.current = true;
          clearPendingGoogleAuth();
          setAuthModalOpen(false);
          notify('Signed in with Google.', 'success');
          if (!pendingGoogleAuth?.pendingAction && viewRef.current === 'landing') {
            setView('dashboard');
          }
        } else if (pendingGoogleAuth) {
          // Came back without completing Google sign-in (e.g. pressed
          // back): do not treat a pre-existing session as explicit auth.
          explicitAuthPendingRef.current = false;
          clearPendingGoogleAuth();
        }
      })
      .catch((err) => {
        clearPendingGoogleAuth();
        if (auth.currentUser) {
          explicitAuthPendingRef.current = true;
          setAuthModalOpen(false);
          return;
        }
        explicitAuthPendingRef.current = false;
        if (pendingGoogleAuth) {
          setAuthModalError(friendlyAuthError(err, 'google', window.location.hostname));
          setAuthModalOpen(true);
        } else {
          console.error('Google redirect sign-in failed:', err);
        }
      });

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        hydratedUidRef.current = null;
        setProfile(null);
        setAuthReady(true);
        return;
      }
      const uid = nextUser.uid;
      // Local side of the merge: current (guest) workspace + this account's
      // on-device cache from previous sessions. Union, never replace, so
      // signing in cannot lose guest notes/quizzes/etc. (previously only
      // documents were merged; everything else was overwritten by cloud).
      const local = stateRef.current;
      const cacheSnap = loadGuestSnapshot(userCacheKey(uid));
      const cachePlat = loadPlatformGuestData(platformUserCacheKey(uid));
      const own = <T extends { ownerId: string }>(items: T[]): T[] =>
        items.map((i) => ({ ...i, ownerId: uid }));
      const localDocs = mergeById(cacheSnap.documents, local.documents).merged;
      const localAttempts = mergeById(cacheSnap.attempts, local.attempts).merged;
      const localCards = mergeById(cacheSnap.flashcardSets, local.flashcardSets).merged;
      const localActs = mergeById(cacheSnap.activities, local.activities).merged;
      const localDaily = mergeDailyRecords(cacheSnap.dailyRecords, local.dailyRecords).merged;
      const localEnrollments = mergeById(cachePlat.enrollments, local.enrollments).merged;
      const localYT = mergeById(cachePlat.youtubeItems, local.youtubeItems).merged;
      const localTutor = mergeById(cachePlat.tutorSessions, local.tutorSessions).merged;
      const localNotes = mergeById(cachePlat.notes, local.notes).merged;
      const localPlanner = mergePlanner(cachePlat.planner, local.planner).merged;
      const localNotifs = mergeById(cachePlat.notifications, local.notifications).merged;
      const localClasses = mergeById(cachePlat.classes, local.classes).merged;
      const localAssignments = mergeById(cachePlat.assignments, local.assignments).merged;
      const localKeys = mergeById(cachePlat.answerKeys, local.answerKeys).merged;
      const localSubs = mergeById(cachePlat.submissions, local.submissions).merged;
      const localEvals = mergeById(cachePlat.evaluations, local.evaluations).merged;
      const localSeen = Array.from(
        new Set([...cacheSnap.seenQuestionIds, ...local.seenQuestionIds])
      );

      const applyWorkspace = (w: {
        documents: StudyDocument[]; attempts: QuizAttempt[]; flashcardSets: FlashcardSet[];
        activities: ActivityEntry[]; dailyRecords: DailyChallengeRecord[]; seenQuestionIds: string[];
        enrollments: LearningEnrollment[]; youtubeItems: YouTubeStudyItem[];
        tutorSessions: TutorChatSession[]; notes: NoteItem[]; planner: StudyPlannerData;
        notifications: AppNotification[]; classes: ClassRoom[]; assignments: Assignment[];
        answerKeys: AnswerKey[]; submissions: AssignmentSubmission[]; evaluations: AssignmentEvaluation[];
      }) => {
        const byDesc = (a: { createdAt: string }, b: { createdAt: string }) =>
          b.createdAt.localeCompare(a.createdAt);
        const byUpdatedDesc = (a: { updatedAt: string }, b: { updatedAt: string }) =>
          b.updatedAt.localeCompare(a.updatedAt);
        setDocuments([...w.documents].sort(byDesc));
        setActiveDocId((prev) =>
          prev && w.documents.some((d) => d.id === prev) ? prev : w.documents[0]?.id ?? null
        );
        setAttempts([...w.attempts].sort(byDesc));
        setSeenQuestionIds(w.seenQuestionIds);
        setFlashcardSets([...w.flashcardSets].sort(byUpdatedDesc));
        setActivities([...w.activities].sort(byDesc).slice(0, 80));
        setDailyRecords([...w.dailyRecords].sort((a, b) => b.dateKey.localeCompare(a.dateKey)));
        setEnrollments(w.enrollments);
        setYouTubeItems([...w.youtubeItems].sort(byUpdatedDesc));
        setTutorSessions([...w.tutorSessions].sort(byUpdatedDesc));
        setNotes([...w.notes].sort(byUpdatedDesc));
        setPlanner({ ...w.planner, ownerId: uid });
        setNotifications([...w.notifications].sort(byDesc));
        setClasses(w.classes);
        setAssignments([...w.assignments].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
        setAnswerKeys(w.answerKeys);
        setSubmissions(w.submissions);
        setEvaluations(w.evaluations);
      };

      try {
        const [
          remoteProfile, remoteDocs, remoteAttempts, remoteCards, remoteActs,
          remoteDaily, remoteEnrollments, remoteYT, remoteTutor, remoteNotes,
          remotePlanner, remoteNotifs, remoteClasses, remoteKeys, remoteEvals,
        ] = await Promise.all([
          fetchUserProfile(uid),
          fetchUserDocuments(uid),
          fetchQuizAttempts(uid),
          fetchFlashcardSets(uid),
          fetchActivities(uid),
          fetchDailyChallenges(uid),
          fetchUserSubcollection<LearningEnrollment>(uid, 'learningEnrollments', 60),
          fetchUserSubcollection<YouTubeStudyItem>(uid, 'youtubeTranscripts', 30),
          fetchUserSubcollection<TutorChatSession>(uid, 'tutorChats', 30),
          fetchUserSubcollection<NoteItem>(uid, 'notes', 80),
          fetchStudyPlanner(uid),
          fetchUserSubcollection<AppNotification>(uid, 'notifications', 50),
          fetchClassesForUser(uid),
          fetchTeacherAnswerKeys(uid),
          fetchEvaluationsForUser(uid),
        ]);
        const remoteAssignments = await fetchAssignmentsForClasses(
          uid, remoteClasses.map((c) => c.id)
        );
        const remoteSubs = await fetchSubmissionsForUser(
          uid, remoteAssignments.filter((a) => a.teacherId === uid).map((a) => a.id)
        );

        // Documents dedupe by content hash as well as id.
        const remoteHashes = new Set(remoteDocs.map((d) => d.contentHash));
        const docsMerge = mergeById(
          remoteDocs,
          own(localDocs).filter(
            (d) => !remoteHashes.has(d.contentHash) || remoteDocs.some((r) => r.id === d.id)
          )
        );
        const attemptsMerge = mergeById(remoteAttempts, own(localAttempts));
        const cardsMerge = mergeById(remoteCards, own(localCards));
        const actsMerge = mergeById(remoteActs, own(localActs));
        const dailyMerge = mergeDailyRecords(remoteDaily, localDaily);
        const enrollMerge = mergeById(remoteEnrollments, own(localEnrollments));
        const ytMerge = mergeById(remoteYT, own(localYT));
        const tutorMerge = mergeById(remoteTutor, own(localTutor));
        const notesMerge = mergeById(remoteNotes, own(localNotes));
        const plannerMerge = mergePlanner(remotePlanner, { ...localPlanner, ownerId: uid });
        const notifMerge = mergeById(remoteNotifs, own(localNotifs));
        // Guest-created shared records: re-own 'guest' ids to this account.
        const reownClass = (c: ClassRoom): ClassRoom => ({
          ...c,
          teacherId: c.teacherId === 'guest' ? uid : c.teacherId,
          studentIds: c.studentIds.map((id) => (id === 'guest' ? uid : id)),
        });
        const classMerge = mergeById(remoteClasses, localClasses.map(reownClass));
        const assignMerge = mergeById(
          remoteAssignments,
          localAssignments.map((a) => ({ ...a, teacherId: a.teacherId === 'guest' ? uid : a.teacherId }))
        );
        const keysMerge = mergeById(
          remoteKeys,
          localKeys.map((k) => ({ ...k, teacherId: k.teacherId === 'guest' ? uid : k.teacherId }))
        );
        const subsMerge = mergeById(
          remoteSubs,
          localSubs.map((s) => ({ ...s, studentId: s.studentId === 'guest' ? uid : s.studentId }))
        );
        const evalsMerge = mergeById(
          remoteEvals,
          localEvals.map((e) => ({
            ...e,
            studentId: e.studentId === 'guest' ? uid : e.studentId,
            teacherId: e.teacherId === 'guest' ? uid : e.teacherId,
          }))
        );

        // Profile: seed a brand-new account from guest progress; credit an
        // existing account only for local attempts never merged before
        // (marker prevents double-counting XP on every sign-in).
        const todayKey = getTodayKey();
        const activityKeys = [
          ...attemptsMerge.merged.map((a) => a.createdAt.slice(0, 10)),
          ...dailyMerge.merged.map((d) => d.dateKey),
        ];
        const computedStreak = computeStreakFromDateKeys(activityKeys, todayKey);
        const lastActive = latestDateKey(activityKeys, todayKey);
        const cardsLearned = cardsMerge.merged.reduce((s, f) => s + f.learnedCount, 0);
        const isNewProfile = !remoteProfile;
        let profile: UserProfile =
          remoteProfile ??
          makeDefaultProfile(nextUser, guestThemeRef.current, guestLanguageRef.current, guestRoleRef.current);
        if (isNewProfile) {
          if (local.guestProfile.displayName.trim()) {
            profile.displayName = local.guestProfile.displayName.trim();
          }
          profile.dailyGoalMinutes = local.guestProfile.dailyGoalMinutes;
          profile.notificationsEnabled = local.guestProfile.notificationsEnabled;
          profile.showOnLeaderboard = local.guestProfile.showOnLeaderboard;
          profile.selectedSubjects = local.guestProfile.selectedSubjects;
        }
        const markerKey = `studymate_merged_attempts_v1:${uid}`;
        let mergedIds = new Set<string>();
        try {
          const raw = window.localStorage.getItem(markerKey);
          if (raw) mergedIds = new Set(JSON.parse(raw) as string[]);
        } catch { /* marker unreadable: localOnly check still guards XP */ }
        const creditable = attemptsMerge.localOnly.filter((a) => !mergedIds.has(a.id));
        if (creditable.length > 0) {
          const weekKey = getWeekKey();
          const xp = creditable.reduce((s, a) => s + a.xpEarned, 0);
          profile = {
            ...profile,
            totalXp: profile.totalXp + xp,
            weeklyXp:
              (profile.weeklyXpResetKey === weekKey ? profile.weeklyXp : 0) +
              creditable
                .filter((a) => getWeekKey(new Date(a.createdAt)) === weekKey)
                .reduce((s, a) => s + a.xpEarned, 0),
            weeklyXpResetKey: weekKey,
            quizzesCompleted: profile.quizzesCompleted + creditable.length,
            questionsAttempted:
              profile.questionsAttempted + creditable.reduce((s, a) => s + a.totalQuestions, 0),
            correctAnswers:
              profile.correctAnswers + creditable.reduce((s, a) => s + a.correctCount, 0),
            perfectScores:
              profile.perfectScores + creditable.filter((a) => a.isPerfect).length,
            totalStudyMinutes:
              profile.totalStudyMinutes +
              creditable.reduce((s, a) => s + Math.max(1, Math.round(a.durationSeconds / 60)), 0),
          };
        } else if (profile.weeklyXpResetKey !== getWeekKey()) {
          profile = { ...profile, weeklyXp: 0, weeklyXpResetKey: getWeekKey() };
        }
        profile = {
          ...profile,
          level: getLevelForXp(profile.totalXp).current.level,
          streak: Math.max(
            profile.lastActiveDate >= new Date(Date.parse(`${todayKey}T00:00:00Z`) - 86400000).toISOString().slice(0, 10) ? profile.streak : 0,
            computedStreak
          ),
          lastActiveDate: lastActive > profile.lastActiveDate ? lastActive : profile.lastActiveDate,
          cardsLearned: Math.max(profile.cardsLearned, cardsLearned),
          unlockedBadges: Array.from(new Set([
            ...profile.unlockedBadges,
            ...evaluateUnlockedBadges(
              {
                quizzesCompleted: profile.quizzesCompleted,
                questionsAttempted: profile.questionsAttempted,
                streak: computedStreak,
                perfectScores: profile.perfectScores,
                unlockedBadges: profile.unlockedBadges,
              },
              attemptsMerge.merged
            ).map((b) => b.id),
          ])),
          updatedAt: new Date().toISOString(),
        };
        setProfile(profile);
        // Persist profile + marker together: only mark attempts merged once
        // the credited XP is safely stored.
        saveUserProfile(profile)
          .then(() => {
            try {
              const all = Array.from(new Set([...mergedIds, ...localAttempts.map((a) => a.id)]));
              window.localStorage.setItem(markerKey, JSON.stringify(all.slice(-500)));
            } catch { /* ignore */ }
            return syncLeaderboardEntry(profile);
          })
          .catch(() => undefined);

        applyWorkspace({
          documents: docsMerge.merged,
          attempts: attemptsMerge.merged,
          flashcardSets: cardsMerge.merged,
          activities: actsMerge.merged,
          dailyRecords: dailyMerge.merged,
          seenQuestionIds: Array.from(new Set([
            ...localSeen,
            ...attemptsMerge.merged.flatMap((a) => a.questionIds),
          ])),
          enrollments: enrollMerge.merged,
          youtubeItems: ytMerge.merged,
          tutorSessions: tutorMerge.merged,
          notes: notesMerge.merged,
          planner: plannerMerge.merged,
          notifications: notifMerge.merged,
          classes: classMerge.merged,
          assignments: assignMerge.merged,
          answerKeys: keysMerge.merged,
          submissions: subsMerge.merged,
          evaluations: evalsMerge.merged,
        });

        // Upload guest/cache-only items so they exist on other devices too.
        // Failures are non-fatal: the per-account local cache keeps them and
        // the next sign-in retries (they stay "localOnly" until uploaded).
        const upload = (p: Promise<unknown>) => { void p.catch(() => undefined); };
        docsMerge.localOnly.forEach((d) => upload(saveStudyDocument(uid, d)));
        attemptsMerge.localOnly.forEach((a) => upload(saveQuizAttempt(uid, a)));
        cardsMerge.localOnly.forEach((c) => upload(saveFlashcardSet(uid, c)));
        actsMerge.localOnly.forEach((a) => upload(saveActivity(uid, a)));
        dailyMerge.localOnly.forEach((d) => upload(saveDailyChallengeRecord(uid, d)));
        enrollMerge.localOnly.forEach((e) =>
          upload(saveUserSubdoc(uid, 'learningEnrollments', e.id, e as unknown as Record<string, unknown>)));
        ytMerge.localOnly.forEach((y) =>
          upload(saveUserSubdoc(uid, 'youtubeTranscripts', y.id,
            { ...y, segments: y.segments.slice(0, 350) } as unknown as Record<string, unknown>)));
        tutorMerge.localOnly.forEach((t) =>
          upload(saveUserSubdoc(uid, 'tutorChats', t.id,
            { ...t, messages: t.messages.slice(-40) } as unknown as Record<string, unknown>)));
        notesMerge.localOnly.forEach((n) =>
          upload(saveUserSubdoc(uid, 'notes', n.id, n as unknown as Record<string, unknown>)));
        notifMerge.localOnly.forEach((n) =>
          upload(saveUserSubdoc(uid, 'notifications', n.id, n as unknown as Record<string, unknown>)));
        if (plannerMerge.changed) {
          upload(saveStudyPlannerRemote(uid, { ...plannerMerge.merged, ownerId: uid }));
        }
        classMerge.localOnly
          .filter((c) => c.teacherId === uid || c.studentIds.includes(uid))
          .forEach((c) => upload(saveClassRemote(c)));
        assignMerge.localOnly
          .filter((a) => a.teacherId === uid)
          .forEach((a) => upload(saveAssignmentRemote(a)));
        keysMerge.localOnly
          .filter((k) => k.teacherId === uid)
          .forEach((k) => upload(saveAnswerKeyRemote(k)));
        subsMerge.localOnly
          .filter((s) => s.studentId === uid)
          .forEach((s) => upload(saveSubmissionRemote(s)));
        evalsMerge.localOnly
          .filter((e) => e.teacherId === uid)
          .forEach((e) => upload(saveEvaluationRemote(e)));
      } catch (err) {
        // Cloud unreachable (offline / rules): fall back to the merged
        // guest + on-device account cache instead of an empty workspace.
        console.error('Error hydrating user account:', err);
        setProfile(
          cacheSnap.cachedProfile ??
            makeDefaultProfile(nextUser, guestThemeRef.current, guestLanguageRef.current, guestRoleRef.current)
        );
        applyWorkspace({
          documents: own(localDocs), attempts: own(localAttempts),
          flashcardSets: own(localCards), activities: own(localActs),
          dailyRecords: localDaily, seenQuestionIds: localSeen,
          enrollments: own(localEnrollments), youtubeItems: own(localYT),
          tutorSessions: own(localTutor), notes: own(localNotes),
          planner: localPlanner, notifications: own(localNotifs),
          classes: localClasses, assignments: localAssignments,
          answerKeys: localKeys, submissions: localSubs, evaluations: localEvals,
        });
        notify('Signed in — showing your saved on-device workspace while cloud sync is unavailable.', 'warning');
      } finally {
        hydratedUidRef.current = uid;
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

      const guestActivityKeys = [
        ...attempts.map((a) => a.createdAt.slice(0, 10)),
        ...dailyRecords.map((d) => d.dateKey),
      ];
      const prevStreak =
        profile?.streak ?? computeStreakFromDateKeys(guestActivityKeys, todayKey);
      const prevLastActive =
        profile?.lastActiveDate ?? latestDateKey(guestActivityKeys, todayKey);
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
    [attempts, dailyRecords, profile, user, pushActivity, pushNotification]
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
      setAuthModalError('');
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signInGoogle = useCallback(async (): Promise<GoogleSignInMethod> => {
    explicitAuthPendingRef.current = true;
    const startRedirect = async (): Promise<GoogleSignInMethod> => {
      // Persist intent (and any pending action) across the full-page
      // round-trip to Google; read back on app load above.
      try {
        window.localStorage.setItem(
          PENDING_GOOGLE_AUTH_KEY,
          serializePendingGoogleAuth({ startedAt: Date.now(), pendingAction })
        );
      } catch {
        // Storage blocked: redirect may still work, landing nav may not.
      }
      await signInWithRedirect(auth, googleProvider);
      return 'redirect';
    };
    try {
      await authPersistenceReady;
      // Desktop: popup. Mobile / installed PWA / in-app webview: redirect
      // (popups are blocked or have nowhere to return to there).
      if (decideGoogleSignInMethod(readSignInEnvironment()) === 'redirect') {
        return await startRedirect();
      }
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (err) {
        // Popup blocked / unsupported environment: retry as redirect.
        // User-cancelled and config errors are NOT retried (see authErrors).
        if (!shouldFallbackToRedirect(err)) throw err;
        return await startRedirect();
      }
      notify('Signed in with Google.', 'success');
      return 'popup';
    } catch (err) {
      explicitAuthPendingRef.current = false;
      try {
        window.localStorage.removeItem(PENDING_GOOGLE_AUTH_KEY);
      } catch {
        // ignore
      }
      throw err;
    }
  }, [notify, pendingAction]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      explicitAuthPendingRef.current = true;
      try {
        await authPersistenceReady;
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
        await authPersistenceReady;
        const trimmedName = name.trim();
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (trimmedName) {
          await updateProfile(cred.user, { displayName: trimmedName });
          const nextProfile = makeDefaultProfile(
            { ...cred.user, displayName: trimmedName } as User,
            guestThemeRef.current,
            guestLanguageRef.current,
            guestRoleRef.current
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
    try {
      window.localStorage.removeItem(PENDING_GOOGLE_AUTH_KEY);
    } catch {
      // ignore
    }
    await signOut(auth);
    const freshGuest = loadGuestSnapshot();
    const freshPlatform = loadPlatformGuestData();
    hydratedUidRef.current = null;
    setProfile(null);
    setGuestProfile(freshGuest.profile);
    setGuestTheme(freshGuest.theme);
    setGuestLanguage(freshGuest.language);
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
      patchInput: Partial<
        Pick<
          UserProfile,
          | 'displayName'
          | 'avatarId'
          | 'role'
          | 'dailyGoalMinutes'
          | 'notificationsEnabled'
          | 'showOnLeaderboard'
          | 'selectedSubjects'
          | 'preferredLanguage'
          | 'theme'
        >
      >,
      options?: { silent?: boolean }
    ) => {
      const patch = { ...patchInput };
      if (patch.role === 'teacher') {
        // Every role switch to Teacher goes through the demo gate first —
        // no caller (Profile select, portal button, future code) can bypass it.
        if (!isTeacherSessionUnlocked()) {
          notify('Teacher mode is locked. Enter the teacher email and password first.', 'warning');
          return;
        }
        setTeacherUnlocked(true);
      }
      if (patch.theme) setGuestTheme(patch.theme);
      if (patch.preferredLanguage) setGuestLanguage(patch.preferredLanguage);
      if (patch.role) {
        // Always persist locally too: guests keep it across reloads, and
        // signed-in users keep it if they later sign out. Signed-in users
        // additionally save it to their cloud profile below.
        setGuestRole(patch.role);
        setStoredGuestRole(patch.role);
      }
      // Guest profile name/goal/settings persist on this device (previously
      // silently dropped for guests, so the name/goal reset on refresh).
      // Mirrored for signed-in users too so sign-out keeps them.
      setGuestProfile((prev) => ({
        displayName: patch.displayName?.trim().slice(0, 80) ?? prev.displayName,
        dailyGoalMinutes:
          patch.dailyGoalMinutes !== undefined
            ? Math.max(10, Math.min(480, Math.floor(patch.dailyGoalMinutes) || 45))
            : prev.dailyGoalMinutes,
        notificationsEnabled: patch.notificationsEnabled ?? prev.notificationsEnabled,
        showOnLeaderboard: patch.showOnLeaderboard ?? prev.showOnLeaderboard,
        selectedSubjects: patch.selectedSubjects ?? prev.selectedSubjects,
      }));
      if (!profile || !user) {
        if (!options?.silent) {
          if (patch.role) notify(`Workspace mode set to ${patch.role}.`, 'info');
          else if (patch.displayName) notify('Name saved on this device.', 'success');
        }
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
      const patchKeys = Object.keys(patch).filter(
        (key) => patch[key as keyof typeof patch] !== undefined
      );
      if (!options?.silent && !(patchKeys.length === 1 && patchKeys[0] === 'avatarId')) {
        notify('Settings saved.', 'success');
      }
    },
    [profile, user, notify]
  );

  const unlockTeacher = useCallback(
    async (email: string, password: string): Promise<TeacherGateResult> => {
      const result = unlockTeacherSession(email, password);
      if (!result.ok) return result;
      setTeacherUnlocked(true);
      try {
        await updateUserSettings({ role: 'teacher' }, { silent: true });
      } catch {
        // Local session + guest role already persist; cloud profile sync
        // must not block opening the portal.
      }
      notify('Teacher Portal unlocked. Welcome, Teacher!', 'success');
      return result;
    },
    [updateUserSettings, notify]
  );

  const lockTeacher = useCallback(async () => {
    lockTeacherSession();
    setTeacherUnlocked(false);
    try {
      await updateUserSettings({ role: 'student' }, { silent: true });
    } catch {
      // Session is already locked locally regardless of cloud sync.
    }
    notify('Teacher mode locked. You are back in Student mode.', 'info');
  }, [updateUserSettings, notify]);

  const deleteAccount = useCallback(async () => {
    if (!user) return;
    const uid = user.uid;
    await deleteAllUserRecords(uid);
    await deleteUser(user);
    clearStoredSnapshot(userCacheKey(uid));
    clearStoredSnapshot(platformUserCacheKey(uid));
    try {
      window.localStorage.removeItem(`studymate_merged_attempts_v1:${uid}`);
    } catch { /* ignore */ }
    hydratedUidRef.current = null;
    const freshGuest = loadGuestSnapshot();
    const freshPlatform = loadPlatformGuestData();
    setProfile(null);
    setGuestProfile(freshGuest.profile);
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
    const activityKeys = [
      ...attempts.map((a) => a.createdAt.slice(0, 10)),
      ...dailyRecords.map((d) => d.dateKey),
    ];
    const computedStreak = computeStreakFromDateKeys(activityKeys, getTodayKey());
    const streak = profile
      ? Math.max(
          profile.lastActiveDate >=
            new Date(Date.now() - 86400000).toISOString().slice(0, 10)
            ? profile.streak
            : 0,
          computedStreak
        )
      : computedStreak;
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
        guestProfile,
        displayName,
        dailyGoalMinutes,
        role,
        teacherUnlocked,
        unlockTeacher,
        lockTeacher,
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
        authModalError,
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
