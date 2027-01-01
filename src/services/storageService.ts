import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  defaultGuestProfile,
  defaultStorage,
  parseGuestProfile,
  parseVersioned,
  wrapVersioned,
  writeWithQuotaFallback,
  type GuestProfileSettings,
} from '../utils/persistence';
import type {
  ActivityEntry,
  ChatMessage,
  DailyChallengeRecord,
  DocumentSummary,
  FlashcardSet,
  LeaderboardEntry,
  QuizAttempt,
  StudyDocument,
  UserProfile,
} from '../types';

export const GUEST_STORAGE_KEY = 'studymate_guest_state_v1';

/** Per-account local cache key: signed-in work survives refresh/offline
 *  without leaking into the guest workspace after sign-out. */
export function userCacheKey(uid: string): string {
  return `studymate_user_state_v2:${uid}`;
}

export interface GuestSnapshot {
  documents: StudyDocument[];
  attempts: QuizAttempt[];
  flashcardSets: FlashcardSet[];
  activities: ActivityEntry[];
  dailyRecords: DailyChallengeRecord[];
  seenQuestionIds: string[];
  theme: 'light' | 'dark';
  language: 'english' | 'tamil' | 'simple_english';
  /** Guest profile name/goal/settings (legacy v1 payloads lack this). */
  profile: GuestProfileSettings;
  /** Full cloud profile, only stored in the per-account cache. */
  cachedProfile?: UserProfile | null;
}

export function emptyGuestSnapshot(): GuestSnapshot {
  return {
    documents: [],
    attempts: [],
    flashcardSets: [],
    activities: [],
    dailyRecords: [],
    seenQuestionIds: [],
    theme: 'dark',
    language: 'english',
    profile: defaultGuestProfile(),
    cachedProfile: null,
  };
}

export function loadGuestSnapshot(key: string = GUEST_STORAGE_KEY): GuestSnapshot {
  const parsed = parseVersioned(defaultStorage()?.getItem(key) ?? null);
  if (!parsed) return emptyGuestSnapshot();
  const p = parsed.data;
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  return {
    documents: arr<StudyDocument>(p.documents),
    attempts: arr<QuizAttempt>(p.attempts),
    flashcardSets: arr<FlashcardSet>(p.flashcardSets),
    activities: arr<ActivityEntry>(p.activities),
    dailyRecords: arr<DailyChallengeRecord>(p.dailyRecords),
    seenQuestionIds: arr<string>(p.seenQuestionIds).filter(
      (x) => typeof x === 'string'
    ),
    theme: p.theme === 'light' ? 'light' : 'dark',
    language:
      p.language === 'tamil' || p.language === 'simple_english'
        ? p.language
        : 'english',
    profile: parseGuestProfile(p.profile),
    cachedProfile:
      p.cachedProfile && typeof p.cachedProfile === 'object'
        ? (p.cachedProfile as UserProfile)
        : null,
  };
}

interface DocPrune {
  maxDocs: number;
  chunkDocs: number;
  maxChunks: number;
  chunkTextCap: number;
  summaryCap: number;
  maxMessages: number;
}

/** Compact documents for local storage: metadata/summaries/chat for many
 *  docs, chunk text (the quota hog) only for the most recent few. */
function compactDocuments(docs: StudyDocument[], prune: DocPrune): StudyDocument[] {
  return docs.slice(0, prune.maxDocs).map((d, i) => ({
    ...d,
    previewText: (d.previewText || '').slice(0, 2000),
    chunks:
      i < prune.chunkDocs
        ? (d.chunks || []).slice(0, prune.maxChunks).map((c) => ({
            ...c,
            text: (c.text || '').slice(0, prune.chunkTextCap),
            embedding: undefined,
          }))
        : [],
    summaries: Object.fromEntries(
      Object.entries(d.summaries || {}).map(([k, v]) => [
        k,
        { ...v, content: (v.content || '').slice(0, prune.summaryCap) },
      ])
    ),
    messages: (d.messages || []).slice(-prune.maxMessages).map((m) => ({
      ...m,
      content: (m.content || '').slice(0, 8000),
    })),
  }));
}

/**
 * Persist a snapshot with quota-tiered pruning. Returns the tier written
 * (0 = full fidelity) or -1 if storage is unavailable/full at every tier.
 * Previously a single QuotaExceededError silently dropped the whole save.
 */
export function saveGuestSnapshot(
  snapshot: GuestSnapshot,
  key: string = GUEST_STORAGE_KEY
): number {
  const tiers: Array<() => unknown> = [
    () =>
      wrapVersioned({
        ...snapshot,
        documents: compactDocuments(snapshot.documents, {
          maxDocs: 25, chunkDocs: 10, maxChunks: 40,
          chunkTextCap: 12000, summaryCap: 30000, maxMessages: 60,
        }),
        attempts: snapshot.attempts.slice(0, 200),
        activities: snapshot.activities.slice(0, 80),
      }),
    () =>
      wrapVersioned({
        ...snapshot,
        documents: compactDocuments(snapshot.documents, {
          maxDocs: 15, chunkDocs: 5, maxChunks: 20,
          chunkTextCap: 3000, summaryCap: 8000, maxMessages: 30,
        }),
        attempts: snapshot.attempts.slice(0, 120),
        activities: snapshot.activities.slice(0, 40),
        flashcardSets: snapshot.flashcardSets.slice(0, 30),
      }),
    // Metadata-only documents: library, XP, flashcards and settings still
    // survive even when chunk text cannot fit.
    () =>
      wrapVersioned({
        ...snapshot,
        documents: compactDocuments(snapshot.documents, {
          maxDocs: 25, chunkDocs: 0, maxChunks: 0,
          chunkTextCap: 0, summaryCap: 2000, maxMessages: 10,
        }),
        attempts: snapshot.attempts.slice(0, 100),
        activities: snapshot.activities.slice(0, 20),
        flashcardSets: snapshot.flashcardSets.slice(0, 20),
      }),
    () =>
      wrapVersioned({
        ...emptyGuestSnapshot(),
        attempts: snapshot.attempts.slice(0, 60),
        dailyRecords: snapshot.dailyRecords.slice(0, 60),
        seenQuestionIds: snapshot.seenQuestionIds.slice(0, 500),
        theme: snapshot.theme,
        language: snapshot.language,
        profile: snapshot.profile,
        cachedProfile: snapshot.cachedProfile ?? null,
      }),
  ];
  return writeWithQuotaFallback(defaultStorage(), key, tiers);
}

export function clearStoredSnapshot(key: string): void {
  try {
    defaultStorage()?.removeItem(key);
  } catch {
    // ignore
  }
}

function safeId(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'id';
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeId(uid)));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  const uid = safeId(profile.uid);
  const path = `users/${uid}`;
  const payload = {
    uid,
    displayName: profile.displayName.slice(0, 80) || 'Student',
    email: (profile.email || '').slice(0, 160),
    photoURL: (profile.photoURL || '').slice(0, 500),
    role: profile.role === 'teacher' ? 'teacher' : 'student',
    dailyGoalMinutes: Math.max(10, Math.min(480, Math.floor(profile.dailyGoalMinutes ?? 45))),
    preferredLanguage: profile.preferredLanguage,
    theme: profile.theme,
    notificationsEnabled: Boolean(profile.notificationsEnabled),
    showOnLeaderboard: Boolean(profile.showOnLeaderboard),
    selectedSubjects: (profile.selectedSubjects || []).slice(0, 60),
    totalXp: Math.max(0, Math.min(10000000, Math.floor(profile.totalXp))),
    weeklyXp: Math.max(0, Math.min(1000000, Math.floor(profile.weeklyXp))),
    weeklyXpResetKey: (profile.weeklyXpResetKey || '').slice(0, 20),
    level: Math.max(1, Math.min(10, Math.floor(profile.level))),
    streak: Math.max(0, Math.min(10000, Math.floor(profile.streak))),
    lastActiveDate: (profile.lastActiveDate || '').slice(0, 20),
    quizzesCompleted: Math.max(0, Math.floor(profile.quizzesCompleted)),
    questionsAttempted: Math.max(0, Math.floor(profile.questionsAttempted)),
    correctAnswers: Math.max(0, Math.floor(profile.correctAnswers)),
    perfectScores: Math.max(0, Math.floor(profile.perfectScores)),
    totalStudyMinutes: Math.max(0, Math.floor(profile.totalStudyMinutes)),
    cardsLearned: Math.max(0, Math.floor(profile.cardsLearned)),
    unlockedBadges: (profile.unlockedBadges || []).slice(0, 50),
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
  try {
    await setDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncLeaderboardEntry(profile: UserProfile): Promise<void> {
  const uid = safeId(profile.uid);
  const path = `leaderboard/${uid}`;
  try {
    if (!profile.showOnLeaderboard) {
      await deleteDoc(doc(db, 'leaderboard', uid)).catch(() => undefined);
      return;
    }
    const accuracy =
      profile.questionsAttempted > 0
        ? Math.round((profile.correctAnswers / profile.questionsAttempted) * 100)
        : 0;
    const entry: LeaderboardEntry = {
      uid,
      displayName: profile.displayName.slice(0, 80) || 'Student',
      totalXp: Math.max(0, Math.floor(profile.totalXp)),
      weeklyXp: Math.max(0, Math.floor(profile.weeklyXp)),
      level: Math.max(1, Math.min(10, Math.floor(profile.level))),
      streak: Math.max(0, Math.floor(profile.streak)),
      quizzesCompleted: Math.max(0, Math.floor(profile.quizzesCompleted)),
      accuracy,
      showOnLeaderboard: true,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'leaderboard', uid), entry);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('showOnLeaderboard', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (err) {
    console.warn('Leaderboard fetch warning:', err);
    return [];
  }
}

export async function saveStudyDocument(uid: string, docItem: StudyDocument): Promise<void> {
  const userId = safeId(uid);
  const docId = safeId(docItem.id);
  const path = `users/${userId}/documents/${docId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'documents', docId), {
      ownerId: userId,
      contentHash: docItem.contentHash.slice(0, 128),
      fileName: docItem.fileName.slice(0, 200),
      fileSize: docItem.fileSize,
      pageCount: Math.max(1, docItem.pageCount),
      wordCount: Math.max(0, docItem.wordCount),
      isScanned: Boolean(docItem.isScanned),
      ocrUsed: Boolean(docItem.ocrUsed),
      subject: (docItem.subject || 'General').slice(0, 80),
      status: docItem.status,
      previewText: (docItem.previewText || '').slice(0, 2000),
      createdAt: docItem.createdAt,
      updatedAt: docItem.updatedAt,
    });
    // Persist chunks (bounded to first 24 chunks for quota discipline)
    const chunks = docItem.chunks.slice(0, 24);
    await Promise.all(
      chunks.map((c) =>
        setDoc(doc(db, 'users', userId, 'documents', docId, 'chunks', safeId(c.id)), {
          ownerId: userId,
          index: c.index,
          pageStart: c.pageStart,
          pageEnd: c.pageEnd,
          text: c.text.slice(0, 12000),
          createdAt: docItem.createdAt,
        })
      )
    );
    // Persist summaries
    await Promise.all(
      Object.values(docItem.summaries).map((s) =>
        saveDocumentSummary(userId, docId, s)
      )
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveDocumentSummary(
  uid: string,
  docId: string,
  summary: DocumentSummary
): Promise<void> {
  const userId = safeId(uid);
  const dId = safeId(docId);
  const sId = safeId(summary.id);
  const path = `users/${userId}/documents/${dId}/summaries/${sId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'documents', dId, 'summaries', sId), {
      ownerId: userId,
      mode: summary.mode.slice(0, 40) || 'quick',
      language: summary.language,
      content: summary.content.trim().slice(0, 30000) || 'Summary unavailable.',
      source: summary.source,
      createdAt:
        typeof summary.createdAt === 'string' && summary.createdAt.length >= 10 && summary.createdAt.length <= 40
          ? summary.createdAt
          : new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveChatMessage(
  uid: string,
  docId: string,
  message: ChatMessage
): Promise<void> {
  const userId = safeId(uid);
  const dId = safeId(docId);
  const mId = safeId(message.id);
  const path = `users/${userId}/documents/${dId}/messages/${mId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'documents', dId, 'messages', mId), {
      ownerId: userId,
      role: message.role,
      content: message.content.slice(0, 12000),
      ...(message.style ? { style: message.style } : {}),
      ...(message.citations ? { citations: message.citations.slice(0, 10) } : {}),
      createdAt: message.createdAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchUserDocuments(uid: string): Promise<StudyDocument[]> {
  const userId = safeId(uid);
  const path = `users/${userId}/documents`;
  try {
    const q = query(
      collection(db, 'users', userId, 'documents'),
      where('ownerId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    const docs: StudyDocument[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      const [chunkSnap, sumSnap, msgSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'users', userId, 'documents', d.id, 'chunks'),
            where('ownerId', '==', userId),
            limit(24)
          )
        ),
        getDocs(
          query(
            collection(db, 'users', userId, 'documents', d.id, 'summaries'),
            where('ownerId', '==', userId),
            limit(24)
          )
        ),
        getDocs(
          query(
            collection(db, 'users', userId, 'documents', d.id, 'messages'),
            where('ownerId', '==', userId),
            limit(40)
          )
        ),
      ]);
      const summaries: Record<string, DocumentSummary> = {};
      for (const sd of sumSnap.docs) {
        const sdata = sd.data() as DocumentSummary;
        summaries[`${sdata.mode}:${sdata.language}`] = { ...sdata, id: sd.id };
      }
      const chunks = chunkSnap.docs
        .map((cd) => ({ id: cd.id, ...(cd.data() as any) }))
        .sort((a, b) => a.index - b.index);
      const messages = msgSnap.docs
        .map((md) => ({ id: md.id, ...(md.data() as any) }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      docs.push({
        id: d.id,
        ownerId: userId,
        contentHash: data.contentHash,
        fileName: data.fileName,
        fileSize: data.fileSize,
        pageCount: data.pageCount,
        wordCount: data.wordCount ?? 0,
        isScanned: Boolean(data.isScanned),
        ocrUsed: Boolean(data.ocrUsed),
        subject: data.subject ?? 'General',
        status: data.status,
        previewText: data.previewText ?? '',
        chunks,
        summaries,
        messages,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      });
    }
    return docs;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function removeUserDocument(uid: string, docId: string): Promise<void> {
  const userId = safeId(uid);
  const dId = safeId(docId);
  try {
    await deleteDoc(doc(db, 'users', userId, 'documents', dId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${userId}/documents/${dId}`);
  }
}

export async function saveQuizAttempt(uid: string, attempt: QuizAttempt): Promise<void> {
  const userId = safeId(uid);
  const aId = safeId(attempt.id);
  try {
    await setDoc(doc(db, 'users', userId, 'quizAttempts', aId), {
      ownerId: userId,
      subjectId: attempt.subjectId.slice(0, 80),
      subjectName: attempt.subjectName.slice(0, 100),
      topic: attempt.topic.slice(0, 120),
      difficulty: attempt.difficulty,
      totalQuestions: attempt.totalQuestions,
      correctCount: attempt.correctCount,
      accuracy: attempt.accuracy,
      xpEarned: attempt.xpEarned,
      isPerfect: attempt.isPerfect,
      isDailyChallenge: attempt.isDailyChallenge,
      durationSeconds: attempt.durationSeconds,
      questionIds: attempt.questionIds.slice(0, 100),
      createdAt: attempt.createdAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${userId}/quizAttempts/${aId}`);
  }
}

export async function fetchQuizAttempts(uid: string): Promise<QuizAttempt[]> {
  const userId = safeId(uid);
  try {
    const q = query(
      collection(db, 'users', userId, 'quizAttempts'),
      where('ownerId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuizAttempt, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/quizAttempts`);
  }
}

export async function saveFlashcardSet(uid: string, setItem: FlashcardSet): Promise<void> {
  const userId = safeId(uid);
  const sId = safeId(setItem.id);
  try {
    await setDoc(doc(db, 'users', userId, 'flashcardSets', sId), {
      ownerId: userId,
      title: setItem.title.slice(0, 140),
      sourceType: setItem.sourceType,
      ...(setItem.sourceId ? { sourceId: setItem.sourceId.slice(0, 128) } : {}),
      cards: setItem.cards.slice(0, 100),
      learnedCount: setItem.learnedCount,
      revisionCount: setItem.revisionCount,
      createdAt: setItem.createdAt,
      updatedAt: setItem.updatedAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}/flashcardSets/${sId}`);
  }
}

export async function fetchFlashcardSets(uid: string): Promise<FlashcardSet[]> {
  const userId = safeId(uid);
  try {
    const q = query(
      collection(db, 'users', userId, 'flashcardSets'),
      where('ownerId', '==', userId),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FlashcardSet, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/flashcardSets`);
  }
}

export async function saveActivity(uid: string, entry: ActivityEntry): Promise<void> {
  const userId = safeId(uid);
  const aId = safeId(entry.id);
  try {
    await setDoc(doc(db, 'users', userId, 'activities', aId), {
      ownerId: userId,
      kind: entry.kind,
      title: entry.title.slice(0, 180),
      xpDelta: Math.max(0, entry.xpDelta),
      createdAt: entry.createdAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${userId}/activities/${aId}`);
  }
}

export async function fetchActivities(uid: string): Promise<ActivityEntry[]> {
  const userId = safeId(uid);
  try {
    const q = query(
      collection(db, 'users', userId, 'activities'),
      where('ownerId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityEntry, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/activities`);
  }
}

export async function saveDailyChallengeRecord(
  uid: string,
  record: DailyChallengeRecord
): Promise<void> {
  const userId = safeId(uid);
  const key = safeId(record.dateKey);
  try {
    await setDoc(doc(db, 'users', userId, 'dailyChallenges', key), {
      ownerId: userId,
      dateKey: record.dateKey,
      correctCount: record.correctCount,
      totalQuestions: record.totalQuestions,
      xpEarned: record.xpEarned,
      createdAt: record.createdAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${userId}/dailyChallenges/${key}`);
  }
}

export async function fetchDailyChallenges(uid: string): Promise<DailyChallengeRecord[]> {
  const userId = safeId(uid);
  try {
    const q = query(
      collection(db, 'users', userId, 'dailyChallenges'),
      where('ownerId', '==', userId),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DailyChallengeRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/dailyChallenges`);
  }
}

export async function deleteAllUserRecords(uid: string): Promise<void> {
  const userId = safeId(uid);
  try {
    await deleteDoc(doc(db, 'leaderboard', userId)).catch(() => undefined);
    await deleteDoc(doc(db, 'users', userId)).catch(() => undefined);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${userId}`);
  }
}
