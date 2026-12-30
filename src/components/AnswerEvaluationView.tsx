import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  History,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { evaluateObjectiveAnswer } from '../utils/evaluationEngine';
import { requestSubjectiveEvaluation } from '../services/aiClient';
import type { AssignmentEvaluation, QuestionEvaluationItem } from '../types';

export const AnswerEvaluationView: React.FC = () => {
  const {
    user,
    profile,
    role,
    assignments,
    answerKeys,
    submissions,
    evaluations,
    saveEvaluationItem,
    saveSubmissionItem,
    notify,
  } = useApp();

  const uid = user?.uid || 'guest';
  const actorName = profile?.displayName || user?.displayName || 'Teacher';

  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  // Teacher sees all submissions for their assignments; students see ONLY their own released evaluations
  const teacherSubmissions = useMemo(
    () => submissions.filter((s) => assignments.some((a) => a.id === s.assignmentId && (a.teacherId === uid || !user))),
    [submissions, assignments, uid, user]
  );

  const studentEvaluations = useMemo(
    () => evaluations.filter((e) => e.studentId === uid && e.status === 'approved_released'),
    [evaluations, uid]
  );

  const activeSub = teacherSubmissions.find((s) => s.id === selectedSubId) ?? teacherSubmissions[0] ?? null;
  const activeAssignment = activeSub ? assignments.find((a) => a.id === activeSub.assignmentId) : null;
  const activeKey = activeAssignment ? answerKeys.find((k) => k.assignmentId === activeAssignment.id) : null;
  const activeEval = activeSub ? evaluations.find((e) => e.submissionId === activeSub.id) ?? null : null;

  const handleRunEvaluation = async () => {
    if (!activeSub || !activeAssignment) return;
    if (!activeKey || !activeKey.confirmedByTeacher) {
      notify('Confirm and lock the official Answer Key in Teacher Portal before evaluating.', 'warning');
      return;
    }

    setEvaluating(true);
    try {
      const items: QuestionEvaluationItem[] = [];
      for (const q of activeKey.questions) {
        const stuEntry = activeSub.answers.find((a) => a.questionId === q.id);
        const studentAnswer = stuEntry?.answer || activeSub.overallText || '';

        const objResult = evaluateObjectiveAnswer(q, studentAnswer);
        if (objResult) {
          items.push(objResult);
          continue;
        }

        // Rubric-grounded AI evaluation for subjective questions
        try {
          const aiRes = await requestSubjectiveEvaluation({
            assignmentTitle: activeAssignment.title,
            questionPrompt: q.prompt || `Question ${q.number}`,
            expectedAnswer: q.expectedAnswer,
            markingCriteria: q.markingCriteria,
            partialMarkRules: q.partialMarkRules,
            studentAnswer,
            maxMarks: q.maxMarks,
          });
          items.push({
            questionId: q.id,
            number: q.number,
            type: q.type,
            studentAnswer,
            expectedAnswer: q.expectedAnswer,
            awardedMarks: aiRes.awardedMarks,
            maxMarks: q.maxMarks,
            method: 'ai_rubric',
            confidence: aiRes.confidence,
            needsReview: aiRes.needsReview,
            feedback: aiRes.feedback,
            missingPoints: aiRes.missingPoints,
          });
        } catch {
          items.push({
            questionId: q.id,
            number: q.number,
            type: q.type,
            studentAnswer,
            expectedAnswer: q.expectedAnswer,
            awardedMarks: 0,
            maxMarks: q.maxMarks,
            method: 'ai_rubric',
            confidence: 0,
            needsReview: true,
            feedback: 'AI grading service unavailable — please score this question manually.',
            missingPoints: ['Manual teacher review required.'],
          });
        }
      }

      const totalAwarded = items.reduce((s, i) => s + i.awardedMarks, 0);
      const totalMax = items.reduce((s, i) => s + i.maxMarks, 0);
      const anyNeedsReview = items.some((i) => i.needsReview);
      const now = new Date().toISOString();

      const nextEval: AssignmentEvaluation = {
        id: activeEval?.id || `eval_${activeSub.id}`,
        submissionId: activeSub.id,
        assignmentId: activeAssignment.id,
        classId: activeAssignment.classId,
        studentId: activeSub.studentId,
        studentName: activeSub.studentName,
        teacherId: uid,
        rubricVersion: activeKey.version,
        items,
        totalAwarded: Math.round(totalAwarded * 2) / 2,
        totalMax,
        overallFeedback: anyNeedsReview
          ? 'Provisional evaluation ready. Some answers are flagged for teacher review before publishing.'
          : 'Provisional evaluation completed against confirmed answer key. Ready for approval.',
        needsReview: anyNeedsReview,
        status: 'provisional',
        history: [
          ...(activeEval?.history ?? []),
          {
            at: now,
            actorName,
            action: 'ai_evaluated',
            totalMarks: Math.round(totalAwarded * 2) / 2,
            note: `Rubric v${activeKey.version}`,
          },
        ],
        createdAt: activeEval?.createdAt || now,
        updatedAt: now,
      };
      await saveEvaluationItem(nextEval);
      await saveSubmissionItem({ ...activeSub, status: 'under_review' });
      notify('Provisional evaluation generated! Review and approve to release marks.', 'success');
    } finally {
      setEvaluating(false);
    }
  };

  const handleOverrideItem = async (questionId: string, newMarks: number, newFeedback: string) => {
    if (!activeEval) return;
    const nextItems = activeEval.items.map((item) =>
      item.questionId === questionId
        ? {
            ...item,
            awardedMarks: Math.max(0, Math.min(item.maxMarks, newMarks)),
            feedback: newFeedback,
            method: 'teacher_override' as const,
            needsReview: false,
            overriddenByTeacher: true,
          }
        : item
    );
    const totalAwarded = Math.round(nextItems.reduce((s, i) => s + i.awardedMarks, 0) * 2) / 2;
    const now = new Date().toISOString();
    await saveEvaluationItem({
      ...activeEval,
      items: nextItems,
      totalAwarded,
      needsReview: nextItems.some((i) => i.needsReview),
      history: [
        ...activeEval.history,
        { at: now, actorName, action: 'teacher_override', totalMarks: totalAwarded, note: `Adjusted ${questionId}` },
      ],
    });
  };

  const handleApproveRelease = async () => {
    if (!activeEval || !activeSub) return;
    const now = new Date().toISOString();
    await saveEvaluationItem({
      ...activeEval,
      status: 'approved_released',
      needsReview: false,
      releasedAt: now,
      history: [
        ...activeEval.history,
        { at: now, actorName, action: 'approved_released', totalMarks: activeEval.totalAwarded, note: 'Published to student' },
      ],
    });
    await saveSubmissionItem({ ...activeSub, status: 'evaluated' });
    notify(`Released ${activeEval.totalAwarded}/${activeEval.totalMax} marks to ${activeEval.studentName}.`, 'success');
  };

  // STUDENT VIEW — strictly isolated released evaluations only
  if (role === 'student') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            My Answer Evaluations
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            View your teacher-approved assignment marks, question-by-question feedback, and improvement points.
          </p>
        </div>

        {studentEvaluations.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <FileCheck2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No released evaluations yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Submitted answers appear here once your teacher reviews and approves the evaluation.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {studentEvaluations.map((ev) => {
              const asg = assignments.find((a) => a.id === ev.assignmentId);
              return (
                <div
                  key={ev.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        {asg?.title || 'Assignment Evaluation'}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Released {ev.releasedAt ? new Date(ev.releasedAt).toLocaleString() : ''} · Rubric v{ev.rubricVersion}
                      </p>
                    </div>
                    <span className="rounded-xl bg-emerald-500/15 px-4 py-1.5 font-mono text-base font-bold text-emerald-700 dark:text-emerald-300">
                      {ev.totalAwarded} / {ev.totalMax}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {ev.items.map((item) => (
                      <div key={item.questionId} className="py-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-900 dark:text-white">Q{item.number}</span>
                          <span className="font-mono font-semibold text-[#1875AD] dark:text-[#87CEEB]">
                            {item.awardedMarks} / {item.maxMarks}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">{item.feedback}</p>
                        {item.missingPoints.length > 0 && (
                          <p className="text-[11px] text-[#E63946]">
                            Missing points: {item.missingPoints.join('; ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // TEACHER REVIEW & EVALUATION WORKSPACE
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Answer Evaluation Workspace
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Run rubric-grounded AI evaluation against confirmed answer keys. All AI marks stay provisional until you approve and release them.
        </p>
      </div>

      {teacherSubmissions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <FileCheck2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No student submissions to evaluate yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Once students submit answers in the Assignments Centre, they appear here for AI-assisted grading and manual approval.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Submissions Queue */}
          <aside className="lg:col-span-4 space-y-2">
            {teacherSubmissions.map((s) => {
              const ev = evaluations.find((e) => e.submissionId === s.id);
              const asg = assignments.find((a) => a.id === s.assignmentId);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSubId(s.id)}
                  className={`w-full text-left rounded-2xl border p-4 transition-colors ${
                    activeSub?.id === s.id
                      ? 'border-[#1875AD] bg-[#DDF3FF]/50 dark:bg-[#87CEEB]/12'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{s.studentName}</p>
                  <p className="text-[11px] text-slate-500 truncate">{asg?.title || 'Assignment'}</p>
                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span className="capitalize font-semibold text-[#1875AD] dark:text-[#87CEEB]">
                      {ev?.status === 'approved_released'
                        ? 'Released'
                        : ev?.status === 'provisional'
                        ? 'Provisional'
                        : s.status.replace('_', ' ')}
                    </span>
                    {ev && (
                      <span className="font-mono font-bold">
                        {ev.totalAwarded}/{ev.totalMax}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Breakdown & Controls */}
          {activeSub && activeAssignment && (
            <section className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {activeSub.studentName} — {activeAssignment.title}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Attempt #{activeSub.attemptNumber} · Answer key:{' '}
                    {activeKey?.confirmedByTeacher ? `Confirmed v${activeKey.version}` : 'Not confirmed yet'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={evaluating}
                    onClick={handleRunEvaluation}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    {evaluating ? 'Evaluating…' : activeEval ? 'Re-run AI Evaluation' : 'Run AI Evaluation'}
                  </button>
                  {activeEval && activeEval.status !== 'approved_released' && (
                    <button
                      type="button"
                      onClick={handleApproveRelease}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Approve &amp; Release
                    </button>
                  )}
                </div>
              </div>

              {activeSub.overallText && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                  <p className="font-bold text-slate-900 dark:text-white mb-1">Student Written Submission</p>
                  {activeSub.overallText}
                </div>
              )}

              {activeEval && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#DDF3FF]/50 dark:bg-slate-800/70 px-4 py-3">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Total Score: <strong className="font-mono text-sm">{activeEval.totalAwarded} / {activeEval.totalMax}</strong>
                    </span>
                    <span className="text-[11px] font-semibold uppercase text-[#1875AD] dark:text-[#87CEEB]">
                      {activeEval.status.replace('_', ' ')}
                    </span>
                  </div>

                  {activeEval.items.map((item) => (
                    <div
                      key={item.questionId}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold font-mono text-[#1875AD] dark:text-[#87CEEB]">
                            Q{item.number}
                          </span>
                          <span className="text-[10px] rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 capitalize text-slate-600 dark:text-slate-300">
                            {item.method.replace('_', ' ')} · {Math.round(item.confidence * 100)}% conf
                          </span>
                          {item.needsReview && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#E63946]">
                              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                              Needs Review
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={item.maxMarks}
                            step={0.5}
                            aria-label={`Override marks for Q${item.number}`}
                            value={item.awardedMarks}
                            onChange={(e) => handleOverrideItem(item.questionId, Number(e.target.value), item.feedback)}
                            className="w-16 min-h-[30px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-mono"
                          />
                          <span className="text-xs font-mono text-slate-500">/ {item.maxMarks}</span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        <strong>Student:</strong> {item.studentAnswer || '(blank)'}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        <strong>Key:</strong> {item.expectedAnswer}
                      </p>
                      <textarea
                        rows={2}
                        value={item.feedback}
                        onChange={(e) => handleOverrideItem(item.questionId, item.awardedMarks, e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 text-xs"
                      />
                    </div>
                  ))}

                  {/* Audit History */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" aria-hidden="true" />
                      Evaluation History (Rubric v{activeEval.rubricVersion})
                    </p>
                    <ul className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {activeEval.history.map((h, i) => (
                        <li key={i}>
                          {new Date(h.at).toLocaleString()} — <strong>{h.actorName}</strong> ({h.action.replace('_', ' ')}, {h.totalMarks} marks) {h.note ? `· ${h.note}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
