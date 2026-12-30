import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  KeyRound,
  Send,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { resolveSubmissionStatus } from '../utils/evaluationEngine';
import { processPdfFile } from '../utils/pdfExtractor';
import type { Assignment, AssignmentSubmission, SubmissionStatus } from '../types';

const STATUS_META: Record<SubmissionStatus, { label: string; style: string }> = {
  upcoming: { label: 'Upcoming', style: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300' },
  available: { label: 'Available', style: 'bg-[#DDF3FF] dark:bg-[#87CEEB]/20 text-[#1875AD] dark:text-[#87CEEB]' },
  in_progress: { label: 'In Progress', style: 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300' },
  submitted: { label: 'Submitted', style: 'bg-blue-100 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300' },
  under_review: { label: 'Under Review', style: 'bg-indigo-100 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300' },
  evaluated: { label: 'Evaluated', style: 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300' },
  returned: { label: 'Returned', style: 'bg-purple-100 dark:bg-purple-950/40 text-purple-800 dark:text-purple-300' },
  overdue: { label: 'Overdue', style: 'bg-[#E63946]/12 text-[#E63946]' },
};

export const AssignmentsView: React.FC = () => {
  const {
    user,
    profile,
    classes,
    assignments,
    answerKeys,
    submissions,
    evaluations,
    joinClassByCode,
    saveSubmissionItem,
    setView,
    notify,
  } = useApp();

  const uid = user?.uid || 'guest';
  const studentName = profile?.displayName || user?.displayName || 'Student';

  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [filter, setFilter] = useState<'all' | SubmissionStatus>('all');
  const [activeAssignment, setActiveAssignment] = useState<Assignment | null>(null);
  const [overallText, setOverallText] = useState('');
  const [perQAnswers, setPerQAnswers] = useState<Record<string, string>>({});
  const [attachName, setAttachName] = useState('');
  const [attachExcerpt, setAttachExcerpt] = useState('');
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const visibleAssignments = useMemo(() => {
    const published = assignments.filter((a) => a.status === 'published' || a.status === 'closed');
    return published
      .map((a) => {
        const sub = submissions.find((s) => s.assignmentId === a.id && s.studentId === uid) ?? null;
        const relEval = evaluations.find(
          (e) => e.assignmentId === a.id && e.studentId === uid && e.status === 'approved_released'
        );
        const status = resolveSubmissionStatus(a, sub, Boolean(relEval));
        return { assignment: a, submission: sub, releasedEval: relEval, status };
      })
      .filter((item) => (filter === 'all' ? true : item.status === filter))
      .sort((a, b) => a.assignment.dueDate.localeCompare(b.assignment.dueDate));
  }, [assignments, submissions, evaluations, uid, filter]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoining(true);
    try {
      const res = await joinClassByCode(joinCode);
      notify(res.message, res.ok ? 'success' : 'warning');
      if (res.ok) setJoinCode('');
    } finally {
      setJoining(false);
    }
  };

  const openAssignment = (a: Assignment, sub: AssignmentSubmission | null) => {
    setActiveAssignment(a);
    setConfirmSubmit(false);
    setOverallText(sub?.overallText || '');
    setAttachName(sub?.attachmentFileName || '');
    setAttachExcerpt(sub?.attachmentExcerpt || '');
    const map: Record<string, string> = {};
    for (const ans of sub?.answers ?? []) {
      map[ans.questionId] = ans.answer;
    }
    setPerQAnswers(map);
  };

  const handleAnswerPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const proc = await processPdfFile(file);
      setAttachName(file.name);
      const excerpt = proc.chunks.map((c) => c.text).join('\n\n').slice(0, 12000);
      setAttachExcerpt(excerpt);
      if (!overallText.trim()) setOverallText(excerpt);
      notify(`Attached ${file.name} and extracted answer text.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not extract PDF text.', 'warning');
    } finally {
      e.target.value = '';
    }
  };

  const persistSubmission = async (status: 'in_progress' | 'submitted') => {
    if (!activeAssignment) return;
    const existing = submissions.find(
      (s) => s.assignmentId === activeAssignment.id && s.studentId === uid
    );
    const now = new Date().toISOString();
    const answersArr = Object.entries(perQAnswers).map(([questionId, answer]) => ({
      questionId,
      answer,
    }));
    const sub: AssignmentSubmission = {
      id: existing?.id || `sub_${activeAssignment.id}_${uid}`,
      assignmentId: activeAssignment.id,
      classId: activeAssignment.classId,
      studentId: uid,
      studentName,
      answers: answersArr,
      overallText: overallText.trim(),
      attachmentFileName: attachName || undefined,
      attachmentExcerpt: attachExcerpt || undefined,
      attemptNumber:
        status === 'submitted'
          ? (existing?.status === 'submitted' || existing?.status === 'returned'
              ? (existing.attemptNumber ?? 1) + 1
              : existing?.attemptNumber ?? 1)
          : existing?.attemptNumber ?? 1,
      status,
      submittedAt: status === 'submitted' ? now : existing?.submittedAt,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    await saveSubmissionItem(sub);
    setConfirmSubmit(false);
    if (status === 'submitted') {
      notify('Assignment submitted successfully!', 'success');
      setActiveAssignment(null);
    } else {
      notify('Draft saved.', 'info');
    }
  };

  if (activeAssignment) {
    const existing = submissions.find(
      (s) => s.assignmentId === activeAssignment.id && s.studentId === uid
    );
    const relEval = evaluations.find(
      (e) => e.assignmentId === activeAssignment.id && e.studentId === uid && e.status === 'approved_released'
    );
    const key = answerKeys.find((k) => k.assignmentId === activeAssignment.id);
    const canSubmit =
      !existing ||
      existing.status === 'in_progress' ||
      existing.status === 'returned' ||
      activeAssignment.allowResubmit;

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <button
          type="button"
          onClick={() => setActiveAssignment(null)}
          className="text-xs font-semibold text-[#1875AD] dark:text-[#87CEEB] hover:underline"
        >
          ← Back to Assignments
        </button>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#1875AD] dark:text-[#87CEEB]">
                {activeAssignment.className} · {activeAssignment.subject}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
                {activeAssignment.title}
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Max {activeAssignment.maxMarks} marks · Due {new Date(activeAssignment.dueDate).toLocaleString()}
              </p>
            </div>
            {relEval && (
              <button
                type="button"
                onClick={() => setView('evaluation')}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                View Result: {relEval.totalAwarded}/{relEval.totalMax}
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line">
            {activeAssignment.instructions}
            {activeAssignment.questionText && (
              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  Question Paper {activeAssignment.questionFileName ? `(${activeAssignment.questionFileName})` : ''}
                </p>
                <p className="text-xs leading-relaxed whitespace-pre-wrap">{activeAssignment.questionText}</p>
              </div>
            )}
          </div>

          {/* Per-question structured inputs if available */}
          {key && key.questions.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Questions ({key.questions.length})
              </h2>
              {key.questions.map((q) => (
                <div key={q.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Q{q.number}. {q.prompt || `Question ${q.number}`}
                    </p>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">{q.maxMarks}m</span>
                  </div>
                  <textarea
                    rows={q.type === 'long_answer' ? 4 : q.type === 'short_answer' ? 3 : 1}
                    value={perQAnswers[q.id] || ''}
                    onChange={(e) => setPerQAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder={`Enter your ${q.type.replace('_', ' ')} answer…`}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 text-sm"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Overall text / Answer Sheet PDF */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Written Response / Additional Notes
            </label>
            <textarea
              rows={5}
              value={overallText}
              onChange={(e) => setOverallText(e.target.value)}
              placeholder="Write your full answer here, or upload your scanned/typed answer sheet PDF below…"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm"
            />
            <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-[#87CEEB] bg-[#F8FCFF] dark:bg-slate-950 px-4 py-2.5 text-xs font-semibold text-[#1875AD] dark:text-[#87CEEB] cursor-pointer">
              <Upload className="w-4 h-4" aria-hidden="true" />
              {attachName ? `Attached: ${attachName}` : 'Upload Answer Sheet PDF'}
              <input type="file" accept="application/pdf" onChange={handleAnswerPdf} className="hidden" />
            </label>
          </div>

          {canSubmit && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              {!confirmSubmit ? (
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => persistSubmission('in_progress')}
                    className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 px-5 text-xs font-semibold"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSubmit(true)}
                    className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    {existing?.status === 'submitted' ? 'Resubmit Assignment' : 'Submit Assignment'}
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Confirm submission for &ldquo;{activeAssignment.title}&rdquo;?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmSubmit(false)}
                      className="min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => persistSubmission('submitted')}
                      className="min-h-[36px] rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white"
                    >
                      Confirm &amp; Submit
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Assignments Centre
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Join classes with your teacher&apos;s code, submit written or PDF answers, and track every status in real time.
          </p>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {classes.length} class{classes.length === 1 ? '' : 'es'} joined
        </span>
      </div>

      {/* Join Class Form */}
      <form
        onSubmit={handleJoin}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
          <KeyRound className="w-4 h-4 text-[#1875AD] dark:text-[#87CEEB]" aria-hidden="true" />
          Join a Class
        </div>
        <input
          type="text"
          maxLength={10}
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          placeholder="Enter 6-char code (e.g. PHY24A)"
          className="flex-1 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono uppercase"
        />
        <button
          type="submit"
          disabled={joining || !joinCode.trim()}
          className="min-h-[40px] rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {joining ? 'Joining…' : 'Join Class'}
        </button>
      </form>

      {/* 8-Status Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {(['all', 'upcoming', 'available', 'in_progress', 'submitted', 'under_review', 'evaluated', 'returned', 'overdue'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`min-h-[32px] rounded-xl px-3 text-[11px] font-semibold capitalize transition-colors ${
              filter === st
                ? 'bg-[#1875AD] text-white'
                : 'bg-white/75 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Assignment List */}
      {visibleAssignments.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <ClipboardCheck className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No assignments match this view
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Enter a class join code above — or switch to Teacher Portal to create your first class and assignment.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleAssignments.map(({ assignment, submission, releasedEval, status }) => {
            const meta = STATUS_META[status];
            return (
              <div
                key={assignment.id}
                className="card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`rounded-lg px-2.5 py-0.5 text-[10px] font-bold uppercase ${meta.style}`}>
                      {meta.label}
                    </span>
                    <span className="text-xs font-mono text-slate-500">{assignment.maxMarks} marks</span>
                  </div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {assignment.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {assignment.className} · {assignment.subject}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {assignment.instructions}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    Due {new Date(assignment.dueDate).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  {releasedEval ? (
                    <span className="text-xs font-bold font-mono text-emerald-600 dark:text-emerald-400">
                      Score: {releasedEval.totalAwarded}/{releasedEval.totalMax}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      {submission ? `Attempt ${submission.attemptNumber}` : 'Not started'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => openAssignment(assignment, submission)}
                    className="min-h-[36px] rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    {releasedEval ? 'View Submission' : submission ? 'Open / Update' : 'Start Assignment'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
