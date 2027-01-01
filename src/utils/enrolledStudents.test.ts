import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEnrolledStudentList } from './enrolledStudents';
import type { AssignmentSubmission } from '../types';

const room = {
  id: 'cls_1',
  studentIds: ['uid_b', 'uid_a', 'guest'],
  studentNames: { uid_a: 'Ananya', guest: '' },
};

test('lists stored names, seeds current user, honest label for unnamed id', () => {
  const list = buildEnrolledStudentList(room, {
    currentUserId: 'guest',
    currentUserName: 'Vel',
  });
  assert.equal(list.length, 3);
  // Current user first, with their own name seeded.
  assert.equal(list[0].id, 'guest');
  assert.equal(list[0].name, 'Vel');
  assert.equal(list[0].isCurrentUser, true);
  const ananya = list.find((s) => s.id === 'uid_a');
  assert.equal(ananya?.name, 'Ananya');
  assert.equal(ananya?.hasStoredName, true);
  const unnamed = list.find((s) => s.id === 'uid_b');
  assert.equal(unnamed?.hasStoredName, false);
  assert.match(unnamed?.name ?? '', /Student/);
});

test('submission names fill gaps; empty class stays honestly empty', () => {
  const submissions = [
    {
      id: 'sub1',
      assignmentId: 'a1',
      classId: 'cls_1',
      studentId: 'uid_b',
      studentName: 'Bala',
      answers: [],
      overallText: '',
      attemptNumber: 1,
      status: 'submitted',
      createdAt: '',
      updatedAt: '',
    } as AssignmentSubmission,
  ];
  const list = buildEnrolledStudentList(room, { submissions });
  assert.equal(list.find((s) => s.id === 'uid_b')?.name, 'Bala');

  assert.deepEqual(
    buildEnrolledStudentList({ id: 'cls_2', studentIds: [], studentNames: {} }),
    []
  );
});

test('duplicate ids collapse and name-only entries are kept', () => {
  const list = buildEnrolledStudentList({
    id: 'cls_3',
    studentIds: ['uid_a', 'uid_a'],
    studentNames: { uid_a: 'Ananya', uid_z: 'Zoya' },
  });
  assert.deepEqual(
    list.map((s) => s.name),
    ['Ananya', 'Zoya']
  );
});
