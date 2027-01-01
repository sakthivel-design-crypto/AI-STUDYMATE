/**
 * Enrolled-students list for a created class (AI StudyMate v17, part C).
 *
 * Built only from data the app actually stores: the class room's
 * `studentIds` + `studentNames`, enriched with names from that class's
 * assignment submissions, and the current user's own name when they are
 * enrolled (guest join stores id "guest" with the guest name). Nothing is
 * invented: an id with no stored name is shown as a stored student id, and
 * a class with nobody enrolled returns an empty list for the honest
 * empty state.
 */
import type { AssignmentSubmission, ClassRoom } from '../types';

export interface EnrolledStudent {
  id: string;
  /** Stored display name, or a honest "Student · <id>" label. */
  name: string;
  /** True when a real stored name exists (not just an id). */
  hasStoredName: boolean;
  isCurrentUser: boolean;
}

export interface EnrolledListOptions {
  currentUserId?: string;
  currentUserName?: string;
  submissions?: AssignmentSubmission[];
}

function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
}

export function buildEnrolledStudentList(
  room: Pick<ClassRoom, 'id' | 'studentIds' | 'studentNames'>,
  options: EnrolledListOptions = {}
): EnrolledStudent[] {
  const names = new Map<string, string>();
  for (const [id, name] of Object.entries(room.studentNames ?? {})) {
    if (id && typeof name === 'string' && name.trim()) names.set(id, name.trim());
  }
  // Submission names fill gaps for students who joined before names were kept.
  for (const sub of options.submissions ?? []) {
    if (sub.classId === room.id && sub.studentId && sub.studentName?.trim()) {
      if (!names.has(sub.studentId)) names.set(sub.studentId, sub.studentName.trim());
    }
  }

  const ids: string[] = [];
  const seen = new Set<string>();
  for (const id of room.studentIds ?? []) {
    if (typeof id === 'string' && id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  // Names stored without a matching id still represent an enrolled student.
  for (const id of names.keys()) {
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }

  const currentUserId = options.currentUserId || '';
  const currentUserName = options.currentUserName?.trim() || '';

  return ids
    .map((id) => {
      const isCurrentUser = Boolean(currentUserId) && id === currentUserId;
      // Seed the current user's own name when they are enrolled but no name
      // was stored for their id.
      const storedName =
        names.get(id) || (isCurrentUser && currentUserName ? currentUserName : '');
      return {
        id,
        name: storedName || `Student · ${shortId(id)}`,
        hasStoredName: Boolean(storedName),
        isCurrentUser,
      };
    })
    .sort((a, b) => {
      if (a.isCurrentUser !== b.isCurrentUser) return a.isCurrentUser ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}
