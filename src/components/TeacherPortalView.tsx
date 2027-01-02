import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { SectionScene } from './SectionScene';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Copy,
  FileKey2,
  Lock,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TeacherGate } from './TeacherGate';
import {
  answerKeyFlowReducer,
  answerKeyStepNumber,
  initialAnswerKeyFlow,
  parseAnswerKeyTextLocally,
  validateAnswerKeyQuestions,
} from '../utils/answerKeyFlow';
import { buildEnrolledStudentList } from '../utils/enrolledStudents';
import { processPdfFile } from '../utils/pdfExtractor';
import { requestParseAnswerKey } from '../services/aiClient';
import type {
  AnswerKey,
  AnswerKeyQuestion,
  AnswerKeyQuestionType,
  Assignment,
  ClassRoom,
} from '../types';

function makeJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const TeacherPortalView: React.FC = () => {
  const {
    user,
    profile,
    role,
    updateUserSettings,
    classes,
    saveClass,
    removeClass,
    assignments,
    saveAssignmentItem,
    removeAssignmentItem,
    answerKeys,
    saveAnswerKeyItem,
    submissions,
    setView,
    notify,
    displayName,
    teacherUnlocked,
    lockTeacher,
  } = useApp();

  const uid = user?.uid || 'guest';
  const teacherName = displayName || 'Teacher';

  const [tab, setTab] = useState<'classes' | 'assignments' | 'answer_keys'>('classes');

  // Class form
  const [className, setClassName] = useState('');
  const [classSubject, setClassSubject] = useState('Physics');
  const [classDesc, setClassDesc] = useState('');

  // Assignment form
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [aTitle, setATitle] = useState('');
  const [aInstructions, setAInstructions] = useState('');
  const [aMaxMarks, setAMaxMarks] = useState(20);
  const [aDueDate, setADueDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [aDuration, setADuration] = useState(45);
  const [aAllowResubmit, setAAllowResubmit] = useState(true);
  const [aAutoObjective, setAAutoObjective] = useState(false);
  const [aFileName, setAFileName] = useState('');
  const [aQuestionText, setAQuestionText] = useState('');

  // Answer key editor
  const [akAssignmentId, setAkAssignmentId] = useState<string>('');
  const [akRawText, setAkRawText] = useState('');
  const [akFileName, setAkFileName] = useState('');
  const [akDraftQuestions, setAkDraftQuestions] = useState<AnswerKeyQuestion[]>([]);
  const [akFlow, dispatchAkFlow] = useReducer(answerKeyFlowReducer, initialAnswerKeyFlow);
  const [akNotice, setAkNotice] = useState('');
  const [expandedClassId, setExpandedClassId] = useState<string | null>(null);
  const akAutoLoadedRef = useRef(false);

  const myClasses = useMemo(
    () => classes.filter((c) => c.teacherId === uid || !user),
    [classes, uid, user]
  );

  const myAssignments = useMemo(
    () => assignments.filter((a) => a.teacherId === uid || !user),
    [assignments, uid, user]
  );

  // The selects display the first item before the user touches them, so the
  // handlers must use the same effective id — previously the answer-key
  // state stayed '' and Extract/Save dead-ended with "Select an assignment
  // first" even though one was visibly selected.
  const effectiveSelectedClassId = selectedClassId || myClasses[0]?.id || '';
  const effectiveAkAssignmentId = akAssignmentId || myAssignments[0]?.id || '';
  const akAssignment = myAssignments.find((a) => a.id === effectiveAkAssignmentId);
  const akValidation = validateAnswerKeyQuestions(akDraftQuestions);
  const akTotalMarks = akDraftQuestions.reduce(
    (sum, q) => sum + (Number(q.maxMarks) || 0),
    0
  );

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;
    const now = new Date().toISOString();
    const room: ClassRoom = {
      id: `cls_${Date.now()}`,
      teacherId: uid,
      teacherName,
      name: className.trim(),
      subject: classSubject.trim() || 'General',
      description: classDesc.trim(),
      joinCode: makeJoinCode(),
      studentIds: [],
      studentNames: {},
      materials: [],
      createdAt: now,
      updatedAt: now,
    };
    await saveClass(room);
    setClassName('');
    setClassDesc('');
    setSelectedClassId(room.id);
    notify(`Created class "${room.name}" — Join Code: ${room.joinCode}`, 'success');
  };

  const handleQuestionPdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processPdfFile(file);
      setAFileName(file.name);
      setAQuestionText(processed.chunks.map((c) => c.text).join('\n\n').slice(0, 15000));
      notify(`Extracted text from ${file.name}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not read PDF.', 'warning');
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateAssignment = async (status: 'draft' | 'published') => {
    const targetClass = myClasses.find((c) => c.id === effectiveSelectedClassId) ?? myClasses[0];
    if (!targetClass) {
      notify('Create a class first before adding an assignment.', 'warning');
      return;
    }
    if (!aTitle.trim()) {
      notify('Enter an assignment title.', 'warning');
      return;
    }
    const now = new Date().toISOString();
    const item: Assignment = {
      id: `asg_${Date.now()}`,
      classId: targetClass.id,
      className: targetClass.name,
      teacherId: uid,
      teacherName,
      title: aTitle.trim(),
      subject: targetClass.subject,
      instructions: aInstructions.trim() || 'Answer all questions clearly and submit before the due date.',
      questionFileName: aFileName || undefined,
      questionText: aQuestionText || undefined,
      maxMarks: Math.max(1, Number(aMaxMarks) || 20),
      dueDate: new Date(`${aDueDate}T23:59:59Z`).toISOString(),
      durationMinutes: aDuration,
      allowResubmit: aAllowResubmit,
      autoReleaseObjective: aAutoObjective,
      status,
      createdAt: now,
      updatedAt: now,
    };
    await saveAssignmentItem(item);
    setATitle('');
    setAInstructions('');
    setAFileName('');
    setAQuestionText('');
    setAkAssignmentId(item.id);
    // Fresh assignment = fresh answer-key flow (no stale draft from another).
    setAkDraftQuestions([]);
    setAkRawText('');
    setAkFileName('');
    setAkNotice('');
    dispatchAkFlow({ type: 'RESET' });
    notify(`Assignment ${status === 'published' ? 'published' : 'saved as draft'}.`, 'success');
  };

  const loadExistingAnswerKey = (assignmentId: string) => {
    setAkAssignmentId(assignmentId);
    setAkNotice('');
    const existing = answerKeys.find((k) => k.assignmentId === assignmentId);
    if (existing) {
      setAkDraftQuestions(existing.questions);
      setAkRawText(existing.rawText || '');
      setAkFileName(existing.sourceFileName || '');
      dispatchAkFlow({
        type: 'LOAD_SAVED',
        confirmed: existing.confirmedByTeacher,
        hasQuestions: existing.questions.length > 0,
        version: existing.version,
        totalMarks: existing.questions.reduce(
          (sum, q) => sum + (Number(q.maxMarks) || 0),
          0
        ),
      });
    } else {
      setAkDraftQuestions([]);
      setAkRawText('');
      setAkFileName('');
      dispatchAkFlow({ type: 'RESET' });
    }
  };

  // First visit: if a saved key exists for the visibly-selected first
  // assignment, load it (only while the teacher has not typed anything).
  useEffect(() => {
    if (akAutoLoadedRef.current) return;
    if (!akAssignmentId && myAssignments.length > 0 && !akRawText && akDraftQuestions.length === 0) {
      akAutoLoadedRef.current = true;
      loadExistingAnswerKey(myAssignments[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myAssignments, akAssignmentId]);

  const handleAnswerKeyPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processPdfFile(file);
      const extracted = processed.chunks.map((c) => c.text).join('\n\n').slice(0, 28000);
      setAkFileName(file.name);
      setAkRawText(extracted);
      setAkDraftQuestions([]);
      if (extracted.trim().length < 10) {
        dispatchAkFlow({
          type: 'EXTRACT_FAILURE',
          error: `No readable text was found in ${file.name} (it may be a scanned PDF). Paste the answer key text below, or add questions manually — you can still continue.`,
        });
        notify('That PDF had no readable text. Paste the key or add questions manually.', 'warning');
      } else {
        dispatchAkFlow({ type: 'KEY_PROVIDED' });
        setAkNotice(`Answer key loaded from ${file.name}. Next step: tap "Extract Draft Questions".`);
        notify(`Extracted text from ${file.name}. Next: Extract Draft Questions.`, 'success');
      }
    } catch (err) {
      dispatchAkFlow({
        type: 'EXTRACT_FAILURE',
        error:
          err instanceof Error
            ? `${err.message} Paste the answer key text below, or add questions manually.`
            : 'Could not read that PDF. Paste the answer key text below, or add questions manually.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleExtractAnswerKey = async () => {
    const asg = akAssignment;
    if (!asg) {
      dispatchAkFlow({
        type: 'EXTRACT_FAILURE',
        error: 'Create an assignment first (Assignments tab), then come back to add its answer key.',
      });
      return;
    }
    if (akRawText.trim().length < 10) {
      dispatchAkFlow({
        type: 'EXTRACT_FAILURE',
        error: 'Upload the answer key PDF or paste the answer key text first — or add questions manually below.',
      });
      return;
    }
    if (!akAssignmentId) setAkAssignmentId(asg.id);
    dispatchAkFlow({ type: 'EXTRACT_START' });
    setAkNotice('');
    try {
      const res = await requestParseAnswerKey({
        assignmentTitle: asg.title,
        rawText: akRawText,
      });
      if (res.questions.length > 0) {
        setAkDraftQuestions(
          res.questions.map((q, idx) => ({ ...q, number: idx + 1 }))
        );
        dispatchAkFlow({ type: 'EXTRACT_SUCCESS', source: 'ai' });
        setAkNotice(
          `Extracted ${res.questions.length} draft questions. Review every answer and mark, then tap "Confirm Answer Key".`
        );
        notify(`Extracted ${res.questions.length} draft questions. Review and confirm below.`, 'success');
        return;
      }
      throw new Error('AI returned no questions.');
    } catch {
      // AI unavailable/empty is not a dead end: extract locally from the
      // same text so review -> confirm -> submit can continue.
      const local = parseAnswerKeyTextLocally(akRawText);
      if (local.length > 0) {
        setAkDraftQuestions(local);
        dispatchAkFlow({ type: 'EXTRACT_SUCCESS', source: 'local' });
        setAkNotice(
          `AI extraction was unavailable, so ${local.length} draft question${local.length === 1 ? '' : 's'} were extracted on this device. Review every answer and mark carefully, then tap "Confirm Answer Key".`
        );
        notify(`Extracted ${local.length} draft questions on this device. Review and confirm below.`, 'success');
      } else {
        dispatchAkFlow({
          type: 'EXTRACT_FAILURE',
          error:
            'No questions could be extracted from that text. Check the answer key text (one numbered answer per line works best), or add questions manually below.',
        });
      }
    }
  };

  const addBlankQuestion = () => {
    setAkDraftQuestions((prev) => [
      ...prev,
      {
        id: `q_${Date.now()}_${prev.length + 1}`,
        number: prev.length + 1,
        type: 'short_answer',
        prompt: '',
        maxMarks: 2,
        expectedAnswer: '',
        markingCriteria: '',
        partialMarkRules: '',
        explanation: '',
      },
    ]);
    dispatchAkFlow({ type: 'ADD_MANUAL_QUESTION' });
  };

  const updateDraftQuestion = (idx: number, patch: Partial<AnswerKeyQuestion>) => {
    setAkDraftQuestions((prev) =>
      prev.map((x, i) => (i === idx ? { ...x, ...patch } : x))
    );
    dispatchAkFlow({ type: 'EDIT_QUESTIONS' });
  };

  const removeDraftQuestion = (idx: number) => {
    setAkDraftQuestions((prev) =>
      prev.filter((_, i) => i !== idx).map((q, i) => ({ ...q, number: i + 1 }))
    );
    dispatchAkFlow({ type: 'EDIT_QUESTIONS' });
  };

  /** Persist the key; throws with a readable message on invalid input. */
  const persistAnswerKey = async (
    confirm: boolean
  ): Promise<{ version: number; totalMarks: number }> => {
    const asg = akAssignment;
    if (!asg) throw new Error('Select an assignment first.');
    if (akDraftQuestions.length === 0) {
      throw new Error('Add at least one question to the answer key.');
    }
    const existing = answerKeys.find((k) => k.assignmentId === asg.id);
    const now = new Date().toISOString();
    const questions = akDraftQuestions.map((q, idx) => ({ ...q, id: existing?.questions[idx]?.id || q.id || `q_${idx + 1}`, number: idx + 1 }));
    const totalMarks = questions.reduce((sum, q) => sum + (Number(q.maxMarks) || 0), 0);
    const keyObj: AnswerKey = {
      id: existing?.id || `ak_${asg.id}`,
      assignmentId: asg.id,
      teacherId: uid,
      version: (existing?.version ?? 0) + 1,
      sourceFileName: akFileName || undefined,
      rawText: akRawText.slice(0, 28000),
      confirmedByTeacher: confirm,
      confirmedAt: confirm ? now : undefined,
      questions,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    await saveAnswerKeyItem(keyObj);
    await saveAssignmentItem({
      ...asg,
      maxMarks: Math.max(1, totalMarks),
      answerKeyId: keyObj.id,
      answerKeyConfirmed: confirm,
    });
    return { version: keyObj.version, totalMarks };
  };

  const handleSaveAnswerKeyDraft = async () => {
    try {
      const { version } = await persistAnswerKey(false);
      setAkNotice(
        `Draft v${version} saved. When the answers look right, tap "Confirm Answer Key" to continue.`
      );
      notify(`Answer key draft v${version} saved.`, 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save the draft. Try again.';
      setAkNotice(message);
      notify(message, 'warning');
    }
  };

  const handleSubmitAnswerKey = async () => {
    if (akFlow.stage !== 'ready_to_submit') return;
    dispatchAkFlow({ type: 'SUBMIT_START' });
    try {
      const { version, totalMarks } = await persistAnswerKey(true);
      dispatchAkFlow({ type: 'SUBMIT_SUCCESS', version, totalMarks });
      setAkNotice('');
      notify(
        `Answer key v${version} submitted and locked for evaluation (${totalMarks} marks).`,
        'success'
      );
    } catch (err) {
      dispatchAkFlow({
        type: 'SUBMIT_FAILURE',
        error:
          err instanceof Error
            ? `${err.message} Your confirmed key is still here — tap "Submit Answer Key" to retry.`
            : 'Submitting failed. Your confirmed key is still here — tap "Submit Answer Key" to retry.',
      });
    }
  };

  const resetAnswerKeyFlow = () => {
    setAkDraftQuestions([]);
    setAkRawText('');
    setAkFileName('');
    setAkNotice('');
    dispatchAkFlow({ type: 'RESET' });
  };

  // Demo gate: the portal content only exists after teacher login. Student
  // views are untouched; locking returns here to the login form.
  if (!teacherUnlocked) {
    return (
      <div className="space-y-6">
        <div className="section-banner card-3d rounded-3xl p-5 sm:p-6">
          <SectionScene view="teacher" />
          <h1 className="type-h1 font-display font-bold text-white">Teacher Portal</h1>
          <p className="mt-1 type-body text-white/85">
            This area is for teachers. Log in with the teacher email and password to continue.
          </p>
        </div>
        <TeacherGate />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="section-banner card-3d rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <SectionScene view="teacher" />
        <div>
          <h1 className="type-h1 font-display font-bold text-white">
            Teacher Portal
          </h1>
          <p className="mt-1 type-body text-white/85">
            Manage classes, create assignments, upload &amp; verify official answer keys, and review student submissions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setView('evaluation')}
            className="min-h-[44px] rounded-xl bg-white px-4 text-xs font-bold text-[color:var(--accent-ink)] shadow-lg cursor-pointer"
          >
            Open Evaluation Queue ({submissions.length})
          </button>
          <button
            type="button"
            onClick={() => void lockTeacher()}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-slate-900/70 px-4 text-xs font-bold text-white ring-1 ring-white/50 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            Lock Teacher Mode
          </button>
        </div>
      </div>

      {/* Honest Role Note */}
      <div className="rounded-2xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-800 bg-[color:var(--accent-soft)] dark:bg-slate-900/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
          <ShieldAlert className="w-4 h-4 theme-accent-text shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Teacher mode is <strong>unlocked</strong> on this device (active mode:{' '}
            <strong className="capitalize">{role}</strong>). It stays unlocked after a refresh
            until you tap <strong>Lock Teacher Mode</strong> — lock it when you finish so
            students cannot open this portal.
          </p>
        </div>
        {role !== 'teacher' && (
          <button
            type="button"
            onClick={() => updateUserSettings({ role: 'teacher' })}
            className="self-start sm:self-auto shrink-0 min-h-[44px] rounded-lg btn-theme px-3 text-xs font-semibold text-white"
          >
            Switch to Teacher Mode
          </button>
        )}
        <button
          type="button"
          onClick={() => void lockTeacher()}
          className="self-start sm:self-auto shrink-0 min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          Lock / Log Out
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
        {[
          { id: 'classes' as const, label: `Classes (${myClasses.length})` },
          { id: 'assignments' as const, label: `Assignments (${myAssignments.length})` },
          { id: 'answer_keys' as const, label: `Answer Keys (${answerKeys.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[44px] rounded-lg px-4 text-xs font-semibold transition-colors ${
              tab === t.id ? 'btn-theme text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* CLASSES TAB */}
      {tab === 'classes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateClass}
            className="card-theme card-3d lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5"
          >
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Create New Class
            </h2>
            <input
              type="text"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="Class name (e.g., Grade 12 Physics A)"
              required
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
            />
            <input
              type="text"
              value={classSubject}
              onChange={(e) => setClassSubject(e.target.value)}
              placeholder="Subject"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
            />
            <textarea
              rows={2}
              value={classDesc}
              onChange={(e) => setClassDesc(e.target.value)}
              placeholder="Brief description or syllabus scope"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
            <button
              type="submit"
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl btn-theme text-xs font-semibold text-white"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Create Class &amp; Generate Join Code
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {myClasses.length === 0 ? (
              <div className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                No classes created yet. Create a class on the left to get a shareable 6-character join code for students.
              </div>
            ) : (
              myClasses.map((room) => {
                const enrolled = buildEnrolledStudentList(room, {
                  currentUserId: uid,
                  currentUserName: displayName,
                  submissions,
                });
                const expanded = expandedClassId === room.id;
                const toggleEnrolled = () =>
                  setExpandedClassId(expanded ? null : room.id);
                return (
                <div
                  key={room.id}
                  className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={toggleEnrolled}
                      aria-expanded={expanded}
                      aria-label={`${room.name} — ${expanded ? 'hide' : 'view'} enrolled students`}
                      className="min-h-[44px] text-left cursor-pointer"
                    >
                      <span className="font-display block text-base font-bold text-slate-900 dark:text-white">
                        {room.name}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {room.subject} {room.description ? `· ${room.description}` : ''}
                      </span>
                      <span className="mt-0.5 block text-[11px] font-semibold theme-accent-text">
                        Tap to {expanded ? 'hide' : 'view'} enrolled students
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeClass(room.id)}
                      aria-label={`Delete ${room.name}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:text-[#E63946] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(room.joinCode);
                        notify(`Copied join code ${room.joinCode}`, 'success');
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[color:var(--accent-soft)] dark:bg-slate-800 px-3 font-mono font-bold theme-accent-text cursor-pointer"
                    >
                      Code: {room.joinCode}
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleEnrolled}
                      aria-expanded={expanded}
                      aria-label={`View ${enrolled.length} enrolled students in ${room.name}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                      {enrolled.length} enrolled student{enrolled.length === 1 ? '' : 's'}
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  {expanded && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Enrolled students ({enrolled.length})
                      </h4>
                      {enrolled.length === 0 ? (
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                          No students have enrolled in this class yet. Share the join code{' '}
                          <span className="font-mono font-bold">{room.joinCode}</span> with your
                          students — they will appear here as soon as they join.
                        </p>
                      ) : (
                        <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
                          {enrolled.map((student, idx) => (
                            <li
                              key={student.id}
                              className="flex min-h-[44px] items-center gap-3 py-2 text-sm"
                            >
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-600 text-[11px] font-black text-white">
                                {idx + 1}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-semibold text-slate-900 dark:text-white">
                                  {student.name}
                                  {student.isCurrentUser ? ' (You)' : ''}
                                </span>
                                <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {student.hasStoredName
                                    ? `Student ID: ${student.id}`
                                    : 'Name not stored for this student yet'}
                                </span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ASSIGNMENTS TAB */}
      {tab === 'assignments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="card-theme card-3d lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Create Assignment
            </h2>
            <select
              aria-label="Select class"
              value={effectiveSelectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {myClasses.length === 0 ? (
                <option value="">Create a class first</option>
              ) : (
                myClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.subject})
                  </option>
                ))
              )}
            </select>
            <input
              type="text"
              value={aTitle}
              onChange={(e) => setATitle(e.target.value)}
              placeholder="Assignment title (e.g., Unit 2 — Laws of Motion Test)"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
            />
            <textarea
              rows={3}
              value={aInstructions}
              onChange={(e) => setAInstructions(e.target.value)}
              placeholder="Instructions for students…"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
            <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-2.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Max Marks
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={aMaxMarks}
                  onChange={(e) => setAMaxMarks(Number(e.target.value))}
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm font-mono"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Due Date
                <input
                  type="date"
                  value={aDueDate}
                  onChange={(e) => setADueDate(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-sm"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Duration (m)
                <input
                  type="number"
                  min={5}
                  max={360}
                  value={aDuration}
                  onChange={(e) => setADuration(Number(e.target.value))}
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm font-mono"
                />
              </label>
            </div>
            <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color:var(--accent-soft)] dark:bg-slate-950 px-4 py-2.5 text-xs font-semibold theme-accent-text cursor-pointer">
              <Upload className="w-4 h-4" aria-hidden="true" />
              {aFileName ? `Attached: ${aFileName}` : 'Attach Question PDF (optional)'}
              <input type="file" accept="application/pdf" onChange={handleQuestionPdfUpload} className="hidden" />
            </label>
            <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={aAllowResubmit} onChange={(e) => setAAllowResubmit(e.target.checked)} className="accent-[var(--accent)]" />
                Allow resubmission
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={aAutoObjective} onChange={(e) => setAAutoObjective(e.target.checked)} className="accent-[var(--accent)]" />
                Auto-grade objective items
              </label>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => handleCreateAssignment('draft')}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                Save Draft
              </button>
              <button
                type="button"
                onClick={() => handleCreateAssignment('published')}
                className="flex-1 min-h-[44px] rounded-xl btn-theme text-xs font-semibold text-white"
              >
                Publish Assignment
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            {myAssignments.length === 0 ? (
              <div className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                No assignments created yet.
              </div>
            ) : (
              myAssignments.map((a) => (
                <div
                  key={a.id}
                  className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">{a.title}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {a.className} · {a.maxMarks} marks · Due {new Date(a.dueDate).toLocaleDateString()}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase ${
                        a.status === 'published'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : a.status === 'closed'
                          ? 'bg-[#E63946]/12 text-[#E63946]'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {a.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        loadExistingAnswerKey(a.id);
                        setTab('answer_keys');
                      }}
                      className="font-semibold theme-accent-text hover:underline inline-flex items-center gap-1"
                    >
                      <FileKey2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {a.answerKeyConfirmed ? 'Edit Answer Key (Confirmed)' : 'Setup Answer Key'}
                    </button>
                    {a.status !== 'published' && (
                      <button
                        type="button"
                        onClick={() => saveAssignmentItem({ ...a, status: 'published' })}
                        className="font-semibold text-emerald-600 hover:underline"
                      >
                        Publish
                      </button>
                    )}
                    {a.status === 'published' && (
                      <button
                        type="button"
                        onClick={() => saveAssignmentItem({ ...a, status: 'closed' })}
                        className="font-semibold text-amber-600 hover:underline"
                      >
                        Close
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void removeAssignmentItem(a.id);
                        if (effectiveAkAssignmentId === a.id) {
                          setAkAssignmentId('');
                          setAkDraftQuestions([]);
                          setAkRawText('');
                          setAkFileName('');
                          dispatchAkFlow({ type: 'RESET' });
                        }
                      }}
                      className="min-h-[44px] font-semibold text-[#E63946] hover:underline ml-auto cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ANSWER KEYS TAB — explicit flow: give key -> extract -> review ->
          confirm prompt -> confirm -> submit -> success (never stuck) */}
      {tab === 'answer_keys' && (
        <div className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
          {/* Stepper */}
          <ol aria-label="Answer key progress" className="flex flex-wrap gap-1.5">
            {['Give Answer Key', 'Extract', 'Review', 'Confirm & Submit', 'Done'].map(
              (label, idx) => {
                const step = idx + 1;
                const current = answerKeyStepNumber(akFlow.stage);
                return (
                  <li
                    key={label}
                    aria-current={step === current ? 'step' : undefined}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[11px] font-bold ${
                      step < current
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : step === current
                          ? 'btn-theme text-white'
                          : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <span aria-hidden="true">{step < current ? '✓' : step}</span>
                    {label}
                  </li>
                );
              }
            )}
          </ol>

          {akFlow.error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 text-xs font-semibold text-amber-800 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {akFlow.error}
            </p>
          )}
          {akNotice && !akFlow.error && (
            <p
              role="status"
              className="rounded-xl bg-[color:var(--accent-soft)] dark:bg-slate-800 px-3.5 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {akNotice}
            </p>
          )}

          {/* Step 1: assignment + give the key (upload or paste) */}
          <div className="flex flex-col md:flex-row gap-3">
            <select
              aria-label="Select assignment for answer key"
              value={effectiveAkAssignmentId}
              onChange={(e) => loadExistingAnswerKey(e.target.value)}
              className="flex-1 min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {myAssignments.length === 0 ? (
                <option value="">Create an assignment first</option>
              ) : (
                myAssignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.maxMarks} marks)
                  </option>
                ))
              )}
            </select>
            <label className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] px-4 text-xs font-semibold theme-accent-text cursor-pointer">
              <Upload className="w-4 h-4" aria-hidden="true" />
              {akFileName || 'Upload Answer Key PDF'}
              <input type="file" accept="application/pdf" onChange={handleAnswerKeyPdf} className="hidden" />
            </label>
          </div>

          {myAssignments.length === 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-600 dark:text-slate-300">
              <p>No assignment exists yet, so there is nothing to attach an answer key to.</p>
              <button
                type="button"
                onClick={() => setTab('assignments')}
                className="mt-2 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl btn-theme px-4 text-xs font-semibold text-white cursor-pointer"
              >
                Go to Assignments
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="answer-key-raw-text" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Official answer key text
            </label>
            <textarea
              id="answer-key-raw-text"
              rows={4}
              value={akRawText}
              onChange={(e) => {
                setAkRawText(e.target.value);
                dispatchAkFlow({ type: 'EDIT_KEY_TEXT' });
              }}
              placeholder="Paste the official answer key here (one numbered answer per line works best), or upload the PDF above. Then tap Extract Draft Questions."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm font-mono"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={akFlow.stage === 'extracting' || akFlow.stage === 'submitting'}
                onClick={() => void handleExtractAnswerKey()}
                className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl btn-theme px-4 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {akFlow.stage === 'extracting' ? 'Extracting…' : 'Extract Draft Questions'}
              </button>
              <button
                type="button"
                onClick={addBlankQuestion}
                className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Question Manually
              </button>
            </div>
          </div>

          {/* Step 3: question-by-question review & edit */}
          {akDraftQuestions.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Review extracted questions ({akDraftQuestions.length} · {akTotalMarks} marks)
              </h3>
              {akDraftQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center gap-2 justify-between">
                    <span className="text-xs font-bold font-mono theme-accent-text">
                      Q{idx + 1}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Question ${idx + 1} type`}
                        value={q.type}
                        onChange={(e) =>
                          updateDraftQuestion(idx, {
                            type: e.target.value as AnswerKeyQuestionType,
                          })
                        }
                        className="min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-sm"
                      >
                        <option value="mcq">MCQ</option>
                        <option value="true_false">True / False</option>
                        <option value="fill_blank">Fill Blank</option>
                        <option value="numerical">Numerical</option>
                        <option value="short_answer">Short Answer</option>
                        <option value="long_answer">Long Answer</option>
                      </select>
                      <input
                        type="number"
                        min={0.5}
                        step={0.5}
                        aria-label={`Question ${idx + 1} marks`}
                        value={q.maxMarks}
                        onChange={(e) =>
                          updateDraftQuestion(idx, {
                            maxMarks: Number(e.target.value) || 0,
                          })
                        }
                        className="w-20 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-sm font-mono"
                      />
                      <span className="text-[11px] text-slate-500">marks</span>
                      <button
                        type="button"
                        onClick={() => removeDraftQuestion(idx)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:text-[#E63946] cursor-pointer"
                        aria-label={`Remove question ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={q.prompt}
                    onChange={(e) => updateDraftQuestion(idx, { prompt: e.target.value })}
                    placeholder="Question prompt"
                    aria-label={`Question ${idx + 1} prompt`}
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                  <textarea
                    rows={2}
                    value={q.expectedAnswer}
                    onChange={(e) =>
                      updateDraftQuestion(idx, { expectedAnswer: e.target.value })
                    }
                    placeholder="Official expected answer (required to confirm)"
                    aria-label={`Question ${idx + 1} official expected answer`}
                    className={`w-full rounded-lg border bg-white dark:bg-slate-900 p-3 text-sm ${
                      q.expectedAnswer.trim()
                        ? 'border-slate-300 dark:border-slate-700'
                        : 'border-amber-400 dark:border-amber-600'
                    }`}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={q.markingCriteria || ''}
                      onChange={(e) =>
                        updateDraftQuestion(idx, { markingCriteria: e.target.value })
                      }
                      placeholder="Marking criteria / rubric (optional)"
                      aria-label={`Question ${idx + 1} marking criteria`}
                      className="min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm"
                    />
                    <input
                      type="text"
                      value={q.partialMarkRules || ''}
                      onChange={(e) =>
                        updateDraftQuestion(idx, { partialMarkRules: e.target.value })
                      }
                      placeholder="Partial mark rules (optional)"
                      aria-label={`Question ${idx + 1} partial mark rules`}
                      className="min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Step 4a: confirm prompt */}
          {akFlow.stage === 'confirm_prompt' && (
            <div
              role="alertdialog"
              aria-label="Confirm answer key"
              className="rounded-2xl border-2 border-emerald-400/70 bg-emerald-50 dark:bg-emerald-950/30 p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Confirm this answer key?
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {akAssignment ? (
                  <>
                    Assignment: <strong>{akAssignment.title}</strong> ·{' '}
                  </>
                ) : null}
                {akDraftQuestions.length} question{akDraftQuestions.length === 1 ? '' : 's'} ·{' '}
                {akTotalMarks} total marks. Student answers will be evaluated against these
                official answers.
              </p>
              {!akValidation.ok && (
                <div className="rounded-xl bg-amber-100/80 dark:bg-amber-950/50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  <p>Fix these before confirming:</p>
                  <ul className="mt-1 list-disc pl-4">
                    {akValidation.problems.slice(0, 6).map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={!akValidation.ok}
                  onClick={() => dispatchAkFlow({ type: 'CONFIRM' })}
                  className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  Yes, Confirm Answer Key
                </button>
                <button
                  type="button"
                  onClick={() => dispatchAkFlow({ type: 'CANCEL_CONFIRM' })}
                  className="min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 text-sm font-semibold cursor-pointer"
                >
                  Go Back &amp; Edit
                </button>
              </div>
            </div>
          )}

          {/* Step 4b: confirmed -> next step is submit */}
          {(akFlow.stage === 'ready_to_submit' || akFlow.stage === 'submitting') && (
            <div className="rounded-2xl border-2 border-emerald-400/70 bg-emerald-50 dark:bg-emerald-950/30 p-5 space-y-3">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                Answer key confirmed
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                Next step: submit the answer key to lock it for evaluation
                {akAssignment ? (
                  <>
                    {' '}
                    of <strong>{akAssignment.title}</strong>
                  </>
                ) : null}{' '}
                ({akDraftQuestions.length} questions · {akTotalMarks} marks).
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={akFlow.stage === 'submitting'}
                  onClick={() => void handleSubmitAnswerKey()}
                  className="min-h-[52px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 text-sm font-black text-white shadow-lg hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                  {akFlow.stage === 'submitting' ? 'Submitting…' : 'Submit Answer Key'}
                </button>
                <button
                  type="button"
                  disabled={akFlow.stage === 'submitting'}
                  onClick={() => dispatchAkFlow({ type: 'EDIT_QUESTIONS' })}
                  className="min-h-[52px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  Back to Edit
                </button>
              </div>
            </div>
          )}

          {/* Step 5: success */}
          {akFlow.stage === 'success' && (
            <div
              role="status"
              className="rounded-2xl border-2 border-emerald-400/70 bg-emerald-50 dark:bg-emerald-950/30 p-5 space-y-3"
            >
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" aria-hidden="true" />
                Answer key submitted successfully
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {akAssignment ? (
                  <>
                    <strong>{akAssignment.title}</strong> ·{' '}
                  </>
                ) : null}
                {akFlow.submittedVersion ? `Version ${akFlow.submittedVersion} · ` : ''}
                {akFlow.submittedTotalMarks ?? akTotalMarks} marks · locked for evaluation.
                Student submissions can now be evaluated against this key.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setView('evaluation')}
                  className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                  Open Evaluation Queue
                </button>
                <button
                  type="button"
                  onClick={() => setTab('assignments')}
                  className="min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 text-sm font-semibold cursor-pointer"
                >
                  View Assignments
                </button>
                <button
                  type="button"
                  onClick={resetAnswerKeyFlow}
                  className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 text-sm font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  Add Another Answer Key
                </button>
                <button
                  type="button"
                  onClick={() => dispatchAkFlow({ type: 'EDIT_QUESTIONS' })}
                  className="min-h-[48px] rounded-xl px-3 text-sm font-semibold theme-accent-text cursor-pointer"
                >
                  Edit This Key
                </button>
              </div>
            </div>
          )}

          {/* Review footer: save draft or move to the confirm prompt */}
          {akDraftQuestions.length > 0 && akFlow.stage === 'review' && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
                Total: {akTotalMarks} marks ({akDraftQuestions.length} questions)
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleSaveAnswerKeyDraft()}
                  className="min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold cursor-pointer"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => dispatchAkFlow({ type: 'REQUEST_CONFIRM' })}
                  className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  Confirm Answer Key
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
