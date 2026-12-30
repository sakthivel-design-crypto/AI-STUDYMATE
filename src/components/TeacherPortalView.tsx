import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FileKey2,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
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
  } = useApp();

  const uid = user?.uid || 'guest';
  const teacherName = profile?.displayName || user?.displayName || 'Teacher';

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
  const [akParsing, setAkParsing] = useState(false);

  const myClasses = useMemo(
    () => classes.filter((c) => c.teacherId === uid || !user),
    [classes, uid, user]
  );

  const myAssignments = useMemo(
    () => assignments.filter((a) => a.teacherId === uid || !user),
    [assignments, uid, user]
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
    const targetClass = myClasses.find((c) => c.id === selectedClassId) ?? myClasses[0];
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
    notify(`Assignment ${status === 'published' ? 'published' : 'saved as draft'}.`, 'success');
  };

  const loadExistingAnswerKey = (assignmentId: string) => {
    setAkAssignmentId(assignmentId);
    const existing = answerKeys.find((k) => k.assignmentId === assignmentId);
    if (existing) {
      setAkDraftQuestions(existing.questions);
      setAkRawText(existing.rawText || '');
      setAkFileName(existing.sourceFileName || '');
    } else {
      setAkDraftQuestions([]);
      setAkRawText('');
      setAkFileName('');
    }
  };

  const handleAnswerKeyPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processPdfFile(file);
      setAkFileName(file.name);
      setAkRawText(processed.chunks.map((c) => c.text).join('\n\n').slice(0, 28000));
      notify(`Extracted text from ${file.name}. Click "Extract Draft Questions" to parse.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not read Answer Key PDF.', 'warning');
    } finally {
      e.target.value = '';
    }
  };

  const handleAiParseAnswerKey = async () => {
    const asg = myAssignments.find((a) => a.id === akAssignmentId);
    if (!asg) {
      notify('Select an assignment first.', 'warning');
      return;
    }
    if (akRawText.trim().length < 10) {
      notify('Upload an Answer Key PDF or paste raw text first.', 'warning');
      return;
    }
    setAkParsing(true);
    try {
      const res = await requestParseAnswerKey({
        assignmentTitle: asg.title,
        rawText: akRawText,
      });
      setAkDraftQuestions(res.questions);
      notify(`Extracted ${res.questions.length} draft questions. Review and confirm every mark below!`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not auto-parse answer key. Add questions manually below.', 'warning');
    } finally {
      setAkParsing(false);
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
  };

  const handleSaveAnswerKey = async (confirm: boolean) => {
    const asg = myAssignments.find((a) => a.id === akAssignmentId);
    if (!asg) {
      notify('Select an assignment first.', 'warning');
      return;
    }
    if (akDraftQuestions.length === 0) {
      notify('Add at least one question to the answer key.', 'warning');
      return;
    }
    const existing = answerKeys.find((k) => k.assignmentId === asg.id);
    const now = new Date().toISOString();
    const totalMax = akDraftQuestions.reduce((sum, q) => sum + (Number(q.maxMarks) || 0), 0);
    const keyObj: AnswerKey = {
      id: existing?.id || `ak_${asg.id}`,
      assignmentId: asg.id,
      teacherId: uid,
      version: (existing?.version ?? 0) + 1,
      sourceFileName: akFileName || undefined,
      rawText: akRawText.slice(0, 28000),
      confirmedByTeacher: confirm,
      confirmedAt: confirm ? now : undefined,
      questions: akDraftQuestions,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    await saveAnswerKeyItem(keyObj);
    await saveAssignmentItem({
      ...asg,
      maxMarks: Math.max(1, totalMax),
      answerKeyId: keyObj.id,
      answerKeyConfirmed: confirm,
    });
    notify(
      confirm
        ? `Answer key v${keyObj.version} confirmed and locked for evaluation (${totalMax} marks).`
        : `Answer key draft v${keyObj.version} saved.`,
      'success'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Teacher Portal
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage classes, create assignments, upload &amp; verify official answer keys, and review student submissions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setView('evaluation')}
          className="self-start sm:self-auto min-h-[40px] rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Open Evaluation Queue ({submissions.length})
        </button>
      </div>

      {/* Honest Role Note */}
      <div className="rounded-2xl border border-[#B8E3F5] dark:border-slate-800 bg-[#DDF3FF]/45 dark:bg-slate-900/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
          <ShieldAlert className="w-4 h-4 text-[#1875AD] dark:text-[#87CEEB] shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Active mode: <strong className="capitalize">{role}</strong>. Note: on the current client-side Firebase Starter deployment without a server-side Admin SDK, Teacher/Student role switching is self-selected. All published classes, assignments, and answer keys are still isolated to the creator&apos;s user ID in Firestore rules.
          </p>
        </div>
        {role !== 'teacher' && (
          <button
            type="button"
            onClick={() => updateUserSettings({ role: 'teacher' })}
            className="self-start sm:self-auto shrink-0 min-h-[34px] rounded-lg bg-[#1875AD] px-3 text-xs font-semibold text-white"
          >
            Switch to Teacher Mode
          </button>
        )}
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
            className={`min-h-[36px] rounded-lg px-4 text-xs font-semibold transition-colors ${
              tab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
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
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5"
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
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
            />
            <input
              type="text"
              value={classSubject}
              onChange={(e) => setClassSubject(e.target.value)}
              placeholder="Subject"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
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
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Create Class &amp; Generate Join Code
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {myClasses.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
                No classes created yet. Create a class on the left to get a shareable 6-character join code for students.
              </div>
            ) : (
              myClasses.map((room) => (
                <div
                  key={room.id}
                  className="card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {room.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {room.subject} {room.description ? `· ${room.description}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeClass(room.id)}
                      aria-label={`Delete ${room.name}`}
                      className="text-slate-400 hover:text-[#E63946] p-1"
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#DDF3FF]/80 dark:bg-slate-800 px-3 py-1.5 font-mono font-bold text-[#1875AD] dark:text-[#87CEEB]"
                    >
                      Code: {room.joinCode}
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                      {room.studentIds.length} enrolled student{room.studentIds.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ASSIGNMENTS TAB */}
      {tab === 'assignments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Create Assignment
            </h2>
            <select
              aria-label="Select class"
              value={selectedClassId || myClasses[0]?.id || ''}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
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
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
            />
            <textarea
              rows={3}
              value={aInstructions}
              onChange={(e) => setAInstructions(e.target.value)}
              placeholder="Instructions for students…"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
            <div className="grid grid-cols-3 gap-2.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Max Marks
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={aMaxMarks}
                  onChange={(e) => setAMaxMarks(Number(e.target.value))}
                  className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-mono"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Due Date
                <input
                  type="date"
                  value={aDueDate}
                  onChange={(e) => setADueDate(e.target.value)}
                  className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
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
                  className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-mono"
                />
              </label>
            </div>
            <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-[#87CEEB] bg-[#F8FCFF] dark:bg-slate-950 px-4 py-2.5 text-xs font-semibold text-[#1875AD] dark:text-[#87CEEB] cursor-pointer">
              <Upload className="w-4 h-4" aria-hidden="true" />
              {aFileName ? `Attached: ${aFileName}` : 'Attach Question PDF (optional)'}
              <input type="file" accept="application/pdf" onChange={handleQuestionPdfUpload} className="hidden" />
            </label>
            <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={aAllowResubmit} onChange={(e) => setAAllowResubmit(e.target.checked)} className="accent-blue-600" />
                Allow resubmission
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={aAutoObjective} onChange={(e) => setAAutoObjective(e.target.checked)} className="accent-blue-600" />
                Auto-grade objective items
              </label>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => handleCreateAssignment('draft')}
                className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                Save Draft
              </button>
              <button
                type="button"
                onClick={() => handleCreateAssignment('published')}
                className="flex-1 min-h-[42px] rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Publish Assignment
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            {myAssignments.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
                No assignments created yet.
              </div>
            ) : (
              myAssignments.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{a.title}</h3>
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
                      className="font-semibold text-[#1875AD] dark:text-[#87CEEB] hover:underline inline-flex items-center gap-1"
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
                      onClick={() => removeAssignmentItem(a.id)}
                      className="font-semibold text-[#E63946] hover:underline ml-auto"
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

      {/* ANSWER KEYS TAB */}
      {tab === 'answer_keys' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row gap-3">
            <select
              aria-label="Select assignment for answer key"
              value={akAssignmentId || myAssignments[0]?.id || ''}
              onChange={(e) => loadExistingAnswerKey(e.target.value)}
              className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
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
            <label className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#87CEEB] px-4 text-xs font-semibold text-[#1875AD] dark:text-[#87CEEB] cursor-pointer">
              <Upload className="w-4 h-4" aria-hidden="true" />
              {akFileName || 'Upload Answer Key PDF'}
              <input type="file" accept="application/pdf" onChange={handleAnswerKeyPdf} className="hidden" />
            </label>
          </div>

          <div className="space-y-2">
            <textarea
              rows={4}
              value={akRawText}
              onChange={(e) => setAkRawText(e.target.value)}
              placeholder="Paste official answer key & marking rubric text here (or upload PDF above), then click Extract Draft Questions to review and edit before confirming."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs font-mono"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={akParsing}
                onClick={handleAiParseAnswerKey}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {akParsing ? 'Extracting…' : 'Extract Draft Questions with AI'}
              </button>
              <button
                type="button"
                onClick={addBlankQuestion}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Question Manually
              </button>
            </div>
          </div>

          {/* Question-by-Question Review & Edit */}
          <div className="space-y-3">
            {akDraftQuestions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <span className="text-xs font-bold font-mono text-[#1875AD] dark:text-[#87CEEB]">
                    Q{idx + 1}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Question ${idx + 1} type`}
                      value={q.type}
                      onChange={(e) =>
                        setAkDraftQuestions((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, type: e.target.value as AnswerKeyQuestionType } : x))
                        )
                      }
                      className="min-h-[32px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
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
                        setAkDraftQuestions((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, maxMarks: Number(e.target.value) || 1 } : x))
                        )
                      }
                      className="w-20 min-h-[32px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-mono"
                    />
                    <span className="text-[11px] text-slate-500">marks</span>
                    <button
                      type="button"
                      onClick={() => setAkDraftQuestions((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-[#E63946] p-1"
                      aria-label="Remove question"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={q.prompt}
                  onChange={(e) =>
                    setAkDraftQuestions((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, prompt: e.target.value } : x))
                    )
                  }
                  placeholder="Question prompt"
                  className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
                />
                <textarea
                  rows={2}
                  value={q.expectedAnswer}
                  onChange={(e) =>
                    setAkDraftQuestions((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, expectedAnswer: e.target.value } : x))
                    )
                  }
                  placeholder="Official expected answer"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={q.markingCriteria || ''}
                    onChange={(e) =>
                      setAkDraftQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, markingCriteria: e.target.value } : x))
                      )
                    }
                    placeholder="Marking criteria / rubric (optional)"
                    className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                  />
                  <input
                    type="text"
                    value={q.partialMarkRules || ''}
                    onChange={(e) =>
                      setAkDraftQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, partialMarkRules: e.target.value } : x))
                      )
                    }
                    placeholder="Partial mark rules (optional)"
                    className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>

          {akDraftQuestions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
                Total: {akDraftQuestions.reduce((s, q) => s + (Number(q.maxMarks) || 0), 0)} marks ({akDraftQuestions.length} questions)
              </p>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSaveAnswerKey(false)}
                  className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveAnswerKey(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  Confirm &amp; Lock Answer Key
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
