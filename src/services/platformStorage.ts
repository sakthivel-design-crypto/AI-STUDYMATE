import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  AnswerKey,
  AppNotification,
  Assignment,
  AssignmentEvaluation,
  AssignmentSubmission,
  ClassRoom,
  LearningEnrollment,
  NoteItem,
  StudyPlannerData,
  TutorChatSession,
  YouTubeStudyItem,
} from '../types';

const PLATFORM_GUEST_KEY = 'studymate_platform_guest_v1';

export interface PlatformGuestData {
  enrollments: LearningEnrollment[];
  youtubeItems: YouTubeStudyItem[];
  tutorSessions: TutorChatSession[];
  notes: NoteItem[];
  planner: StudyPlannerData;
  notifications: AppNotification[];
  classes: ClassRoom[];
  assignments: Assignment[];
  answerKeys: AnswerKey[];
  submissions: AssignmentSubmission[];
  evaluations: AssignmentEvaluation[];
}

export function makeDefaultPlanner(ownerId = 'guest'): StudyPlannerData {
  return {
    ownerId,
    schedule: [],
    goals: [],
    exams: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadPlatformGuestData(): PlatformGuestData {
  try {
    const raw = localStorage.getItem(PLATFORM_GUEST_KEY);
    if (!raw) throw new Error('empty');
    const p = JSON.parse(raw);
    return {
      enrollments: Array.isArray(p.enrollments) ? p.enrollments : [],
      youtubeItems: Array.isArray(p.youtubeItems) ? p.youtubeItems : [],
      tutorSessions: Array.isArray(p.tutorSessions) ? p.tutorSessions : [],
      notes: Array.isArray(p.notes) ? p.notes : [],
      planner: p.planner && typeof p.planner === 'object' ? p.planner : makeDefaultPlanner('guest'),
      notifications: Array.isArray(p.notifications) ? p.notifications : [],
      classes: Array.isArray(p.classes) ? p.classes : [],
      assignments: Array.isArray(p.assignments) ? p.assignments : [],
      answerKeys: Array.isArray(p.answerKeys) ? p.answerKeys : [],
      submissions: Array.isArray(p.submissions) ? p.submissions : [],
      evaluations: Array.isArray(p.evaluations) ? p.evaluations : [],
    };
  } catch {
    return {
      enrollments: [],
      youtubeItems: [],
      tutorSessions: [],
      notes: [],
      planner: makeDefaultPlanner('guest'),
      notifications: [],
      classes: [],
      assignments: [],
      answerKeys: [],
      submissions: [],
      evaluations: [],
    };
  }
}

export function savePlatformGuestData(data: PlatformGuestData): void {
  try {
    const compact: PlatformGuestData = {
      ...data,
      youtubeItems: data.youtubeItems.slice(0, 15).map((y) => ({
        ...y,
        segments: y.segments.slice(0, 200),
      })),
      tutorSessions: data.tutorSessions.slice(0, 20).map((t) => ({
        ...t,
        messages: t.messages.slice(-30),
      })),
      notes: data.notes.slice(0, 60),
      notifications: data.notifications.slice(0, 40),
    };
    localStorage.setItem(PLATFORM_GUEST_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function safeId(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'id';
}

// --- User-isolated subcollections under /users/{uid}/... ---

export async function fetchUserSubcollection<T extends { id: string }>(
  uid: string,
  subName: string,
  maxItems = 50
): Promise<T[]> {
  const userId = safeId(uid);
  try {
    const q = query(
      collection(db, 'users', userId, subName),
      where('ownerId', '==', userId),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) } as T));
  } catch (err) {
    console.warn(`Could not load ${subName}:`, err);
    return [];
  }
}

export async function saveUserSubdoc(
  uid: string,
  subName: string,
  docId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const userId = safeId(uid);
  const id = safeId(docId);
  await setDoc(doc(db, 'users', userId, subName, id), {
    ...payload,
    ownerId: userId,
  });
}

export async function deleteUserSubdoc(
  uid: string,
  subName: string,
  docId: string
): Promise<void> {
  const userId = safeId(uid);
  const id = safeId(docId);
  await deleteDoc(doc(db, 'users', userId, subName, id));
}

export async function fetchStudyPlanner(uid: string): Promise<StudyPlannerData> {
  const userId = safeId(uid);
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'studyPlans', 'default'));
    if (snap.exists()) return snap.data() as StudyPlannerData;
  } catch (err) {
    console.warn('Could not load study planner:', err);
  }
  return makeDefaultPlanner(userId);
}

export async function saveStudyPlanner(uid: string, data: StudyPlannerData): Promise<void> {
  const userId = safeId(uid);
  await setDoc(doc(db, 'users', userId, 'studyPlans', 'default'), {
    ownerId: userId,
    schedule: data.schedule.slice(0, 80),
    goals: data.goals.slice(0, 80),
    exams: data.exams.slice(0, 40),
    updatedAt: data.updatedAt,
  });
}

// --- Shared Classroom, Assignment, Answer Key, Submission & Evaluation Collections ---

export async function saveClassRoom(room: ClassRoom): Promise<void> {
  const id = safeId(room.id);
  await setDoc(doc(db, 'classes', id), {
    ...room,
    id,
    teacherId: safeId(room.teacherId),
    studentIds: room.studentIds.slice(0, 200),
    materials: room.materials.slice(0, 60),
  });
}

export async function deleteClassRoom(classId: string): Promise<void> {
  await deleteDoc(doc(db, 'classes', safeId(classId)));
}

export async function fetchClassesForUser(uid: string): Promise<ClassRoom[]> {
  const userId = safeId(uid);
  const results = new Map<string, ClassRoom>();
  try {
    const [taughtSnap, enrolledSnap] = await Promise.all([
      getDocs(query(collection(db, 'classes'), where('teacherId', '==', userId), limit(40))),
      getDocs(query(collection(db, 'classes'), where('studentIds', 'array-contains', userId), limit(40))),
    ]);
    for (const d of [...taughtSnap.docs, ...enrolledSnap.docs]) {
      results.set(d.id, { id: d.id, ...(d.data() as Omit<ClassRoom, 'id'>) });
    }
  } catch (err) {
    console.warn('Could not load classes:', err);
  }
  return Array.from(results.values());
}

export async function findClassByJoinCode(joinCode: string): Promise<ClassRoom | null> {
  const code = joinCode.trim().toUpperCase();
  if (!code) return null;
  try {
    const snap = await getDocs(
      query(collection(db, 'classes'), where('joinCode', '==', code), limit(1))
    );
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<ClassRoom, 'id'>) };
  } catch (err) {
    console.warn('Join code lookup failed:', err);
    return null;
  }
}

export async function saveAssignment(item: Assignment): Promise<void> {
  const id = safeId(item.id);
  await setDoc(doc(db, 'assignments', id), {
    ...item,
    id,
    classId: safeId(item.classId),
    teacherId: safeId(item.teacherId),
  });
}

export async function deleteAssignment(assignmentId: string): Promise<void> {
  await deleteDoc(doc(db, 'assignments', safeId(assignmentId)));
}

export async function fetchAssignmentsForClasses(
  uid: string,
  classIds: string[]
): Promise<Assignment[]> {
  const userId = safeId(uid);
  const map = new Map<string, Assignment>();
  try {
    const taught = await getDocs(
      query(collection(db, 'assignments'), where('teacherId', '==', userId), limit(60))
    );
    for (const d of taught.docs) {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<Assignment, 'id'>) });
    }
    const batchIds = classIds.slice(0, 10);
    if (batchIds.length > 0) {
      const enrolled = await getDocs(
        query(
          collection(db, 'assignments'),
          where('classId', 'in', batchIds),
          where('status', '==', 'published'),
          limit(80)
        )
      );
      for (const d of enrolled.docs) {
        map.set(d.id, { id: d.id, ...(d.data() as Omit<Assignment, 'id'>) });
      }
    }
  } catch (err) {
    console.warn('Could not load assignments:', err);
  }
  return Array.from(map.values());
}

export async function saveAnswerKey(key: AnswerKey): Promise<void> {
  const id = safeId(key.id);
  await setDoc(doc(db, 'answerKeys', id), {
    ...key,
    id,
    assignmentId: safeId(key.assignmentId),
    teacherId: safeId(key.teacherId),
    questions: key.questions.slice(0, 100),
  });
}

export async function fetchTeacherAnswerKeys(teacherId: string): Promise<AnswerKey[]> {
  const tId = safeId(teacherId);
  try {
    const snap = await getDocs(
      query(collection(db, 'answerKeys'), where('teacherId', '==', tId), limit(60))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnswerKey, 'id'>) }));
  } catch (err) {
    console.warn('Could not load answer keys:', err);
    return [];
  }
}

export async function saveSubmission(sub: AssignmentSubmission): Promise<void> {
  const id = safeId(sub.id);
  await setDoc(doc(db, 'submissions', id), {
    ...sub,
    id,
    assignmentId: safeId(sub.assignmentId),
    classId: safeId(sub.classId),
    studentId: safeId(sub.studentId),
    answers: sub.answers.slice(0, 100),
  });
}

export async function fetchSubmissionsForUser(
  uid: string,
  taughtAssignmentIds: string[]
): Promise<AssignmentSubmission[]> {
  const userId = safeId(uid);
  const map = new Map<string, AssignmentSubmission>();
  try {
    const mine = await getDocs(
      query(collection(db, 'submissions'), where('studentId', '==', userId), limit(80))
    );
    for (const d of mine.docs) {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) });
    }
    const batch = taughtAssignmentIds.slice(0, 10);
    if (batch.length > 0) {
      const classSubs = await getDocs(
        query(collection(db, 'submissions'), where('assignmentId', 'in', batch), limit(100))
      );
      for (const d of classSubs.docs) {
        map.set(d.id, { id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) });
      }
    }
  } catch (err) {
    console.warn('Could not load submissions:', err);
  }
  return Array.from(map.values());
}

export async function saveEvaluation(ev: AssignmentEvaluation): Promise<void> {
  const id = safeId(ev.id);
  await setDoc(doc(db, 'evaluations', id), {
    ...ev,
    id,
    submissionId: safeId(ev.submissionId),
    assignmentId: safeId(ev.assignmentId),
    classId: safeId(ev.classId),
    studentId: safeId(ev.studentId),
    teacherId: safeId(ev.teacherId),
    items: ev.items.slice(0, 100),
    history: ev.history.slice(-30),
  });
}

export async function fetchEvaluationsForUser(uid: string): Promise<AssignmentEvaluation[]> {
  const userId = safeId(uid);
  const map = new Map<string, AssignmentEvaluation>();
  try {
    const [asStudent, asTeacher] = await Promise.all([
      getDocs(
        query(
          collection(db, 'evaluations'),
          where('studentId', '==', userId),
          where('status', '==', 'approved_released'),
          limit(80)
        )
      ),
      getDocs(query(collection(db, 'evaluations'), where('teacherId', '==', userId), limit(100))),
    ]);
    for (const d of [...asStudent.docs, ...asTeacher.docs]) {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<AssignmentEvaluation, 'id'>) });
    }
  } catch (err) {
    console.warn('Could not load evaluations:', err);
  }
  return Array.from(map.values());
}
