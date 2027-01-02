import React, { useMemo, useState } from 'react';
import { SectionScene } from './SectionScene';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  History,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { evaluateObjectiveAnswer, evaluateSubjectiveLocally } from '../utils/evaluationEngine';
import { requestOcrForPage, requestPaperEvaluation, requestSubjectiveEvaluation } from '../services/aiClient';
import { processPdfFile } from '../utils/pdfExtractor';
import type { AssignmentEvaluation, QuestionEvaluationItem } from '../types';
import { FormattedProse } from './FormattedProse';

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
      displayName,
  } = useApp();

  const uid = user?.uid || 'guest';
  const actorName = displayName || 'Teacher';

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
      for (const [qi, q] of activeKey.questions.entries()) {
        const stuEntry = activeSub.answers.find((a) => a.questionId === q.id) ?? activeSub.answers[qi];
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
            awardedMarks: aiRes.awardedMarks > 0 ? aiRes.awardedMarks : Math.max(aiRes.awardedMarks, evaluateSubjectiveLocally(q, studentAnswer).awardedMarks),
            maxMarks: q.maxMarks,
            method: 'ai_rubric',
            confidence: aiRes.confidence,
            needsReview: aiRes.needsReview,
            feedback: aiRes.feedback,
            missingPoints: aiRes.missingPoints,
          });
        } catch {
          // v15: local key-point evaluation instead of bare 0
          items.push(evaluateSubjectiveLocally(q, studentAnswer));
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
        <div className="section-banner card-3d rounded-3xl p-5 sm:p-6">
        <SectionScene view="evaluation" />
          <h1 className="type-h1 font-display font-bold text-white">
            My Answer Evaluations
          </h1>
          <p className="mt-1 type-body text-white/85">
            View your teacher-approved assignment marks, question-by-question feedback, and improvement points.
          </p>
        </div>

        <SelfEvaluationPanel notify={notify} />
        {studentEvaluations.length === 0 ? (
          <div className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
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
                  className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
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
                          <span className="font-mono font-semibold theme-accent-text">
                            {item.awardedMarks} / {item.maxMarks}
                          </span>
                        </div>
                        <FormattedProse content={item.feedback} compact />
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
      <div className="section-banner card-3d rounded-3xl p-5 sm:p-6">
        <h1 className="type-h1 font-display font-bold text-white">
          Answer Evaluation Workspace
        </h1>
        <p className="mt-1 type-body text-white/85">
          Run rubric-grounded AI evaluation against confirmed answer keys. All AI marks stay provisional until you approve and release them.
        </p>
      </div>

      <SelfEvaluationPanel notify={notify} />
      {teacherSubmissions.length === 0 ? (
        <div className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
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
                      ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{s.studentName}</p>
                  <p className="text-[11px] text-slate-500 truncate">{asg?.title || 'Assignment'}</p>
                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span className="capitalize font-semibold theme-accent-text">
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
            <section className="card-theme card-3d lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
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
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl btn-theme px-4 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    {evaluating ? 'Evaluating…' : activeEval ? 'Re-run AI Evaluation' : 'Run AI Evaluation'}
                  </button>
                  {activeEval && activeEval.status !== 'approved_released' && (
                    <button
                      type="button"
                      onClick={handleApproveRelease}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Approve &amp; Release
                    </button>
                  )}
                </div>
              </div>

              {activeSub.overallText && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                  <p className="font-bold text-slate-900 dark:text-white mb-1">Student Written Submission</p>
                  {activeSub.overallText}
                </div>
              )}

              {activeEval && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[color:var(--accent-soft)] dark:bg-slate-800/70 px-4 py-3">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Total Score: <strong className="font-mono text-sm">{activeEval.totalAwarded} / {activeEval.totalMax}</strong>
                    </span>
                    <span className="text-[11px] font-semibold uppercase theme-accent-text">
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
                          <span className="text-xs font-bold font-mono theme-accent-text">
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
                            className="w-16 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-sm font-mono"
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
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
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

/* v16 Self-evaluation: upload question paper + answer sheet, evaluate now */
interface SelfEvalResult {
  id: string; title: string; createdAt: string; source: string;
  totalAwarded: number; totalMax: number; overallFeedback: string;
  items: Array<{ number: number; question: string; awardedMarks: number; maxMarks: number; feedback: string; missingPoints: string[]; improvement: string }>;
}
const SELF_KEY = 'studymate-self-evaluations-v1';

function localPaperEvaluation(questionText: string, answerText: string, totalMarks: number): SelfEvalResult {
  const splitQ = (t: string) => t.split(/\n(?=\s*(?:Q(?:uestion)?\s*)?\d{1,2}[.)]\s)/i).map((x) => x.trim()).filter((x) => x.length > 12);
  const qs = splitQ(questionText).slice(0, 20);
  const as = splitQ(answerText);
  const list = qs.length ? qs : [questionText.slice(0, 400)];
  const per = Math.max(0.5, Math.round((totalMarks / list.length) * 2) / 2);
  const stop = new Set('what is the a an of and or in to for with explain describe define write list state give'.split(' '));
  const items = list.map((q, i) => {
    const ans = as[i] || answerText;
    const keys = Array.from(new Set(q.toLowerCase().match(/[a-z]{4,}/g) || [])).filter((w) => !stop.has(w)).slice(0, 14);
    const hit = keys.filter((k) => ans.toLowerCase().includes(k));
    const ratio = keys.length ? hit.length / keys.length : 0.4;
    const awarded = Math.round(Math.min(0.85, ratio) * per * 2) / 2;
    return { number: i + 1, question: q.slice(0, 220), awardedMarks: awarded, maxMarks: per,
      feedback: `Local check: ${hit.length}/${keys.length} key points covered. AI limit mudinjirundha idhu provisional local marks.`,
      missingPoints: keys.filter((k) => !hit.includes(k)).slice(0, 5),
      improvement: 'Key terms + example + diagram points sethu ezhudhuna marks adhigam varum.' };
  });
  return { id: `self_${Date.now()}`, title: 'Self Evaluation (local)', createdAt: new Date().toISOString(), source: 'local',
    totalAwarded: items.reduce((a, i) => a + i.awardedMarks, 0), totalMax: items.reduce((a, i) => a + i.maxMarks, 0),
    overallFeedback: 'Local provisional evaluation — AI available aana marupadiyum Evaluate pannunga.', items };
}

const SelfEvaluationPanel: React.FC<{ notify: (m: string, k?: 'success' | 'warning' | 'info') => void }> = ({ notify }) => {
  const [qText, setQText] = React.useState('');
  const [aText, setAText] = React.useState('');
  const [qName, setQName] = React.useState('');
  const [aName, setAName] = React.useState('');
  const [totalMarksText, setTotalMarksText] = React.useState('25');
  const totalMarks = Math.min(500, Math.max(1, Math.round(Number(totalMarksText)) || 25));
  const [busy, setBusy] = React.useState('');
  const [results, setResults] = React.useState<SelfEvalResult[]>(() => {
    try { return JSON.parse(localStorage.getItem(SELF_KEY) || '[]'); } catch { return []; }
  });

  const extract = async (file: File): Promise<string> => {
    if (file.type.startsWith('image/')) {
      const buf = await file.arrayBuffer();
      let bin = ''; const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const mime = (file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg') as 'image/png' | 'image/jpeg' | 'image/webp';
      return requestOcrForPage(1, btoa(bin), mime);
    }
    const proc = await processPdfFile(file);
    return proc.chunks.map((c) => c.text).join('\n');
  };
  const onFile = async (kind: 'q' | 'a', file?: File | null) => {
    if (!file) return;
    setBusy(kind === 'q' ? 'Question paper padikiren…' : 'Answer sheet padikiren…');
    try {
      const text = await extract(file);
      if (!text.trim()) throw new Error('empty');
      if (kind === 'q') { setQText(text); setQName(file.name); } else { setAText(text); setAName(file.name); }
      notify(`${file.name} ready — text keezha theriyudhu, check pannunga.`, 'success');
    } catch { notify('Indha file padikka mudiyala — PDF/photo clear-a irukanum, illa text paste pannunga.', 'warning'); }
    finally { setBusy(''); }
  };
  const evaluate = async () => {
    if (qText.trim().length < 10 || aText.trim().length < 5) { notify('Question paper + answer sheet rendu upload/paste pannunga.', 'warning'); return; }
    setBusy('Black Panther evaluate panraan…');
    let result: SelfEvalResult;
    try {
      const r = await requestPaperEvaluation({ title: qName || 'Self Evaluation', questionText: qText.slice(0, 24000), answerText: aText.slice(0, 24000), totalMarks });
      result = { id: `self_${Date.now()}`, title: qName || 'Self Evaluation', createdAt: new Date().toISOString(), source: 'ai',
        totalAwarded: r.totalAwarded, totalMax: r.totalMax, overallFeedback: r.overallFeedback, items: r.items };
    } catch {
      result = localPaperEvaluation(qText, aText, totalMarks);
      notify('AI available illa — local evaluation ready.', 'info');
    }
    const next = [result, ...results].slice(0, 20);
    setResults(next);
    try { localStorage.setItem(SELF_KEY, JSON.stringify(next)); } catch { /* full */ }
    setBusy('');
    notify(`Evaluation ready: ${result.totalAwarded}/${result.totalMax} marks`, 'success');
  };

  const box = (kind: 'q' | 'a', label: string, name: string, text: string, setText: (v: string) => void) => (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5">
      <p className="text-sm font-bold text-slate-900 dark:text-white">{label}</p>
      <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[color:var(--accent)] bg-[color:var(--accent-soft)] px-4 py-3 text-sm font-bold theme-accent-text">
        📄 {name || 'PDF / Photo upload pannunga'}
        <input type="file" accept=".pdf,.txt,.md,image/*" className="sr-only" aria-label={label}
          onChange={(e) => void onFile(kind, e.target.files?.[0])} />
      </label>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5}
        placeholder="…illa text inga paste pannunga"
        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm" />
    </div>
  );

  return (
    <section className="card-theme card-3d rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Neengale Evaluate Pannunga (Self Evaluation)</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Question paper + unga answer sheet upload pannunga — question-by-question marks, feedback, improvement points varum.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {box('q', '1. Question Paper', qName, qText, setQText)}
        {box('a', '2. Student Answer Sheet', aName, aText, setAText)}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
          Total Marks
          <input type="text" inputMode="numeric" pattern="[0-9]*" placeholder="e.g. 25" value={totalMarksText}
            onChange={(e) => setTotalMarksText(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
            onBlur={() => setTotalMarksText(String(totalMarks))}
            aria-label="Total Marks"
            className="mt-1 block w-28 min-h-[48px] rounded-xl border-2 border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 text-base font-bold text-slate-900 dark:text-white placeholder:text-slate-400 caret-slate-900 dark:caret-white focus:border-[color:var(--accent)] focus:outline-none focus:ring-2 focus:ring-[color:var(--accent-soft)]" />
        </label>
        <button type="button" disabled={Boolean(busy)} onClick={() => void evaluate()}
          className="min-h-[52px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl btn-theme px-8 text-sm font-bold text-white disabled:opacity-60 cursor-pointer">
          <Sparkles className="w-4 h-4" aria-hidden="true" /> {busy || 'Evaluate Pannunga'}
        </button>
      </div>
      {busy && <p role="status" className="text-xs font-semibold theme-accent-text">{busy}</p>}
      {results.map((r) => (
        <article key={r.id} className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-slate-900 dark:text-white">{r.title} <span className="text-[10px] uppercase text-slate-500">({r.source})</span></p>
            <span className="rounded-xl bg-emerald-500/15 px-4 py-1.5 font-mono text-base font-bold text-emerald-700 dark:text-emerald-300">{r.totalAwarded} / {r.totalMax}</span>
          </div>
          {r.overallFeedback && <FormattedProse content={r.overallFeedback} compact />}
          <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
            {r.items.map((i) => (
              <div key={i.number} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold">Q{i.number}. {i.question.slice(0, 120)}</span>
                  <span className="font-mono font-bold theme-accent-text shrink-0">{i.awardedMarks} / {i.maxMarks}</span>
                </div>
                <FormattedProse content={i.feedback} compact />
                {i.missingPoints.length > 0 && <p className="text-[11px] text-[#E63946]">Missing: {i.missingPoints.join('; ')}</p>}
                {i.improvement && <p className="text-[11px] text-emerald-700 dark:text-emerald-300">💡 {i.improvement}</p>}
              </div>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
};
