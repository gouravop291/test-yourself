import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Printer,
  RefreshCw,
} from 'lucide-react';
import type { TestAttempt, TestPaper } from '../types';
import { computeGradeAndBand } from '../utils/validateTest';
import { MathText } from '../utils/mathText';

interface TestCompletedViewProps {
  paper: TestPaper;
  attempt: TestAttempt;
  onUpdateAttempt: (updated: TestAttempt) => void;
  onOpenStrictChecker: () => void;
  onOpenPrint: () => void;
  onRetestWeakTopics: (weakTopics: string[]) => void;
}

export const TestCompletedView: React.FC<TestCompletedViewProps> = ({
  paper,
  attempt,
  onUpdateAttempt,
  onOpenStrictChecker,
  onOpenPrint,
  onRetestWeakTopics,
}) => {
  const [selfCheckOpen, setSelfCheckOpen] = useState(false);

  const isMcq = (type: string): boolean => type === 'MCQ' || type === 'ASSERTION_REASON';
  const writtenQuestions = paper.questions.filter((q) => !isMcq(q.type));

  const setPointScore = (qId: string, mpIdx: number, val: number): void => {
    const nextScores = {
      ...attempt.selfCheckScores,
      [qId]: {
        ...(attempt.selfCheckScores[qId] || {}),
        [mpIdx]: val,
      },
    };
    const writtenSum = writtenQuestions.reduce((sum, q) => {
      const qMap = nextScores[q.id] || {};
      return sum + Object.values(qMap).reduce((s, v) => s + v, 0);
    }, 0);
    const totalSelf = Math.round((attempt.autoMcqScore + writtenSum) * 100) / 100;
    const pct = attempt.totalMax > 0 ? Math.round((totalSelf / attempt.totalMax) * 1000) / 10 : 0;
    const { grade } = computeGradeAndBand(pct);

    onUpdateAttempt({
      ...attempt,
      selfCheckScores: nextScores,
      totalSelfCheckedScore: totalSelf,
      percentage: pct,
      grade,
    });
  };

  const currentTotal = attempt.totalSelfCheckedScore ?? attempt.autoMcqScore;
  const currentPct = attempt.totalMax > 0 ? Math.round((currentTotal / attempt.totalMax) * 1000) / 10 : 0;
  const { grade, band } = computeGradeAndBand(currentPct);

  const weakTopics = Array.from(
    new Set(
      paper.questions
        .filter((q) => {
          if (isMcq(q.type)) return attempt.mcqSelections[q.id] !== q.correctOptionIndex;
          const qScores = attempt.selfCheckScores[q.id];
          if (!qScores) return false;
          const earned = Object.values(qScores).reduce((s, v) => s + v, 0);
          return earned < q.marks;
        })
        .map((q) => q.topicTag)
    )
  );

  return (
    <div className="space-y-5 pb-10">
      {/* Header Banner */}
      <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-5 text-center space-y-2">
        <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
        <h2 className="text-2xl font-bold text-white">Test Completed — Choose Next Step</h2>
        <p className="text-xs sm:text-sm text-emerald-200 tabular-nums">
          {paper.title} • Auto MCQ Score: <strong>{attempt.autoMcqScore} / {attempt.autoMcqMax}</strong>
          {attempt.negativePenalty > 0 ? ` (−${attempt.negativePenalty} neg)` : ''} • Time:{' '}
          {Math.floor(attempt.timeTakenSeconds / 60)}m {attempt.timeTakenSeconds % 60}s
        </p>
      </div>

      {/* 3 Clear Next-Step Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={onOpenStrictChecker}
          className="text-left rounded-2xl border border-indigo-500/50 bg-[#131B2E] hover:bg-indigo-950/40 p-5 space-y-2.5 transition shadow-lg"
        >
          <div className="w-10 h-10 rounded-xl bg-indigo-600/25 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
            <Camera className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-white text-base">Strict Checker (Upload Answer Photos)</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Grade your handwritten sheets strictly like a real board examiner against marking points, keywords, units, and steps.
          </p>
          <span className="inline-block text-xs font-semibold text-indigo-300">Open Strict Checker →</span>
        </button>

        <button
          type="button"
          onClick={() => setSelfCheckOpen((v) => !v)}
          className="text-left rounded-2xl border border-emerald-500/40 bg-[#131B2E] hover:bg-emerald-950/30 p-5 space-y-2.5 transition shadow-lg"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-white text-base">Check Grade &amp; Answer Key (Self-Check)</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Unlock the official Answer Key and tick 0 / 0.5 / Full on each written marking point to compute your grade.
          </p>
          <span className="inline-block text-xs font-semibold text-emerald-300">
            {selfCheckOpen ? 'Hide Self-Check' : 'Unlock Answer Key →'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenPrint}
          className="text-left rounded-2xl border border-slate-700 bg-[#131B2E] hover:bg-slate-800/80 p-5 space-y-2.5 transition shadow-lg"
        >
          <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-200">
            <Printer className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-white text-base">Print Paper / Result Card</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Save the original question paper, official answer key, or graded report card as a crisp A4 PDF.
          </p>
          <span className="inline-block text-xs font-semibold text-slate-300">Open Print Sheet →</span>
        </button>
      </div>

      {/* Expandable Self-Check & Official Answer Key */}
      {selfCheckOpen && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-indigo-500/40 bg-[#131B2E] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs uppercase font-bold tracking-wider text-slate-400">Live Self-Check Grade Stamp</div>
              <div className="text-2xl font-bold text-white tabular-nums mt-0.5">
                {currentTotal} / {attempt.totalMax} &nbsp;•&nbsp; {currentPct}% &nbsp;•&nbsp; Grade {grade}
              </div>
              <div className="text-xs text-emerald-300 font-semibold">{band}</div>
            </div>
            {weakTopics.length > 0 && (
              <button
                type="button"
                onClick={() => onRetestWeakTopics(weakTopics)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-bold text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retest Incorrect / Weak Questions
              </button>
            )}
          </div>

          {paper.questions.map((q) => {
            const mcq = isMcq(q.type);
            const chosen = attempt.mcqSelections[q.id];
            const mcqCorrect = mcq && chosen === q.correctOptionIndex;

            return (
              <div key={q.id} className="rounded-2xl border border-slate-800 bg-[#131B2E] p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-sm font-medium text-white">
                    <span className="font-bold text-indigo-400 mr-1.5">Q{q.number}.</span>
                    <MathText text={q.questionText} />
                  </div>
                  <span className="text-xs font-bold tabular-nums text-slate-300 shrink-0">[{q.marks}m]</span>
                </div>

                {mcq ? (
                  <div
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      mcqCorrect
                        ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                        : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                    }`}
                  >
                    <div>
                      Your Choice: {chosen !== undefined ? `(${String.fromCharCode(65 + chosen)})` : 'Unattempted'} •{' '}
                      Correct: <strong>({String.fromCharCode(65 + (q.correctOptionIndex ?? 0))})</strong>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs text-slate-300 rounded-xl bg-slate-950/70 border border-slate-800 p-3">
                      <strong className="text-emerald-300">Model Answer:</strong>{' '}
                      <MathText text={q.correctAnswer} />
                    </div>
                    <div className="space-y-1.5">
                      {q.markingPoints.map((mp, mpIdx) => {
                        const earned = attempt.selfCheckScores[q.id]?.[mpIdx] ?? 0;
                        const half = Math.round((mp.marks / 2) * 100) / 100;
                        return (
                          <div
                            key={mpIdx}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/70 border border-slate-800 px-3 py-2 text-xs"
                          >
                            <span className="text-slate-200 flex-1">
                              {mp.point} <span className="text-slate-400">({mp.marks}m)</span>
                            </span>
                            <div className="flex items-center gap-1 tabular-nums">
                              {[0, half, mp.marks].map((val, bIdx) => (
                                <button
                                  key={bIdx}
                                  type="button"
                                  onClick={() => setPointScore(q.id, mpIdx, val)}
                                  className={`px-2.5 py-1 rounded-md font-semibold border ${
                                    earned === val
                                      ? val === mp.marks
                                        ? 'bg-emerald-600 border-emerald-500 text-white'
                                        : val === 0
                                          ? 'bg-rose-600/40 border-rose-500 text-rose-100'
                                          : 'bg-amber-600/40 border-amber-500 text-amber-100'
                                      : 'bg-slate-950 border-slate-700 text-slate-400'
                                  }`}
                                >
                                  {bIdx === 0 ? '0' : bIdx === 1 ? half : 'Full'}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {q.commonTrapHint && (
                  <p className="text-[11px] text-amber-300/90 italic">Trap hint: {q.commonTrapHint}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
