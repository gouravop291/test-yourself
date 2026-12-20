import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Flag,
  Grid,
  Lock,
  Pause,
  Play,
  PlusCircle,
  RotateCcw,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { TestAttempt, TestPaper, WrittenStatus } from '../types';
import { playTimeUpChime, playWarningChime } from '../utils/audio';
import { MathText } from '../utils/mathText';
import { ConfirmModal } from './ConfirmModal';

interface ExamViewProps {
  paper: TestPaper;
  audioMuted: boolean;
  onToggleMute: () => void;
  onOpenTvMode: (remainingSeconds: number, timerRunning: boolean, toggleFn: () => void, doneFn: () => void) => void;
  onCompleteAttempt: (attempt: TestAttempt) => void;
  onExitToPreview: () => void;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ExamView: React.FC<ExamViewProps> = ({
  paper,
  audioMuted,
  onToggleMute,
  onOpenTvMode,
  onCompleteAttempt,
  onExitToPreview,
}) => {
  const totalSeconds = Math.max(60, paper.durationMinutes * 60);
  const [startedAt] = useState(() => new Date().toISOString());
  const [remainingSeconds, setRemainingSeconds] = useState(totalSeconds);
  const [timerRunning, setTimerRunning] = useState(true);
  const endTimeRef = useRef<number>(Date.now() + totalSeconds * 1000);
  const warned5MinRef = useRef(false);
  const timeUpFiredRef = useRef(false);

  const [mcqSelections, setMcqSelections] = useState<Record<string, number>>({});
  const [writtenStatus, setWrittenStatus] = useState<Record<string, WrittenStatus>>({});
  const [scratchpad, setScratchpad] = useState<Record<string, string>>({});
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [timeUpModal, setTimeUpModal] = useState(false);

  // Absolute wall-clock countdown to avoid drift in background tabs
  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      const nextSec = Math.max(0, Math.round((endTimeRef.current - Date.now()) / 1000));
      setRemainingSeconds(nextSec);

      if (nextSec <= 300 && nextSec > 0 && !warned5MinRef.current) {
        warned5MinRef.current = true;
        playWarningChime(audioMuted);
      }

      if (nextSec === 0 && !timeUpFiredRef.current) {
        timeUpFiredRef.current = true;
        setTimerRunning(false);
        playTimeUpChime(audioMuted);
        setTimeUpModal(true);
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [timerRunning, audioMuted]);

  const toggleTimer = (): void => {
    setTimerRunning((running) => {
      if (running) {
        return false;
      }
      endTimeRef.current = Date.now() + remainingSeconds * 1000;
      return true;
    });
  };

  const resetTimer = (): void => {
    warned5MinRef.current = false;
    timeUpFiredRef.current = false;
    setRemainingSeconds(totalSeconds);
    endTimeRef.current = Date.now() + totalSeconds * 1000;
    setTimerRunning(true);
  };

  const addFiveMinutes = (): void => {
    const next = remainingSeconds + 300;
    setRemainingSeconds(next);
    endTimeRef.current = Date.now() + next * 1000;
  };

  const isMcq = (type: string): boolean => type === 'MCQ' || type === 'ASSERTION_REASON';

  const mcqQuestions = paper.questions.filter((q) => isMcq(q.type));
  const writtenQuestions = paper.questions.filter((q) => !isMcq(q.type));

  const attemptedMcqs = mcqQuestions.filter((q) => mcqSelections[q.id] !== undefined).length;
  const solvedWritten = writtenQuestions.filter((q) => writtenStatus[q.id] === 'SOLVED_ON_PAPER').length;
  const flaggedCount = paper.questions.filter((q) => writtenStatus[q.id] === 'FLAGGED').length;
  const unattemptedCount = paper.questions.length - attemptedMcqs - solvedWritten;

  const finalizeAttempt = (): void => {
    setTimerRunning(false);
    let autoMcqScore = 0;
    let autoMcqMax = 0;
    let negativePenalty = 0;

    for (const q of mcqQuestions) {
      autoMcqMax += q.marks;
      const chosen = mcqSelections[q.id];
      if (chosen !== undefined) {
        if (chosen === q.correctOptionIndex) {
          autoMcqScore += q.marks;
        } else if (paper.negativeMarkingPerWrongMcq > 0) {
          negativePenalty += paper.negativeMarkingPerWrongMcq;
        }
      }
    }

    autoMcqScore = Math.max(0, Math.round((autoMcqScore - negativePenalty) * 100) / 100);
    const timeTakenSeconds = Math.max(1, totalSeconds - remainingSeconds);

    const attempt: TestAttempt = {
      id: `attempt-${Date.now()}`,
      paperId: paper.id,
      paperTitle: paper.title,
      startedAt,
      completedAt: new Date().toISOString(),
      timeTakenSeconds,
      mcqSelections,
      writtenStatus,
      scratchpad,
      selfCheckScores: {},
      autoMcqScore,
      autoMcqMax: Math.round(autoMcqMax * 100) / 100,
      negativePenalty: Math.round(negativePenalty * 100) / 100,
      totalMax: paper.computedTotalMarks || paper.requestedTotalMarks,
    };

    setConfirmOpen(false);
    setTimeUpModal(false);
    onCompleteAttempt(attempt);
  };

  const scrollToQuestion = (qId: string): void => {
    const el = document.getElementById(`exam-q-${qId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setPaletteOpen(false);
  };

  const lowTime = remainingSeconds <= 300;

  return (
    <div className="space-y-4 pb-24">
      {/* Sticky Countdown & Locked Key Header */}
      <div className="no-print sticky top-[57px] z-30 rounded-2xl border border-slate-700 bg-[#0F172A]/95 backdrop-blur px-3 py-2.5 shadow-xl flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className={`rounded-xl px-3 py-1 font-bold text-lg tabular-nums border ${
              lowTime
                ? 'border-rose-500/60 bg-rose-950/60 text-rose-300'
                : 'border-indigo-500/40 bg-indigo-950/40 text-white'
            }`}
          >
            {formatClock(remainingSeconds)}
          </div>
          <button
            type="button"
            onClick={toggleTimer}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100"
            title={timerRunning ? 'Pause timer' : 'Resume timer'}
          >
            {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={addFiveMinutes}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Add 5 minutes"
          >
            <PlusCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={resetTimer}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            title="Reset timer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            title={audioMuted ? 'Unmute chimes' : 'Mute chimes'}
          >
            {audioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/40 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
            <Lock className="w-3 h-3" />
            Answer Key Locked
          </span>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200"
          >
            <Grid className="w-3.5 h-3.5" />
            Palette
          </button>
          <button
            type="button"
            onClick={() => onOpenTvMode(remainingSeconds, timerRunning, toggleTimer, () => setConfirmOpen(true))}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200"
          >
            <Tv className="w-3.5 h-3.5" />
            TV
          </button>
        </div>
      </div>

      {/* Authentic Exam Banner */}
      <div className="rounded-2xl border border-slate-700 bg-white text-black font-exam p-4 sm:p-6 text-center">
        <h1 className="text-xl sm:text-2xl font-bold tracking-[0.14em] uppercase">TEST YOURSELF</h1>
        <p className="text-sm font-semibold mt-0.5">{paper.examSubtitle} — {paper.title}</p>
        <p className="text-xs text-neutral-700 mt-1 tabular-nums">
          {paper.classLevel} • {paper.subject} • Time: {paper.durationMinutes} min • Max Marks: {paper.requestedTotalMarks}
        </p>
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-300 px-3 py-0.5 text-[11px] font-sans font-semibold text-amber-900">
          <Lock className="w-3 h-3" />
          Answer Key Locked — Complete the test or wait for timer to finish.
        </div>
      </div>

      {/* Questions List */}
      <div className="space-y-4">
        {paper.sections.map((sec) => {
          const qs = paper.questions.filter((q) => q.sectionId === sec.id);
          if (qs.length === 0) return null;
          return (
            <div key={sec.id} className="space-y-3">
              <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-indigo-300 uppercase tracking-wide">
                    SECTION {sec.code} — {sec.title}
                  </h2>
                  <p className="text-[11px] text-slate-400">{sec.instructions}</p>
                </div>
              </div>

              {qs.map((q) => {
                const selected = mcqSelections[q.id];
                const wStatus = writtenStatus[q.id] || 'NOT_STARTED';
                const mcq = isMcq(q.type);

                return (
                  <div
                    key={q.id}
                    id={`exam-q-${q.id}`}
                    className={`rounded-2xl border p-4 space-y-3 transition ${
                      wStatus === 'FLAGGED'
                        ? 'border-amber-500/50 bg-amber-950/15'
                        : 'border-slate-800 bg-[#131B2E]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-sm sm:text-base text-slate-100 leading-relaxed">
                        <span className="font-bold text-indigo-400 mr-2">Q{q.number}.</span>
                        <MathText text={q.questionText} />
                      </div>
                      <span className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-200 shrink-0">
                        [{q.marks}]
                      </span>
                    </div>

                    {q.subParts && q.subParts.length > 0 && (
                      <div className="pl-5 space-y-1 text-sm text-slate-300">
                        {q.subParts.map((sp, i) => (
                          <div key={i}>
                            <strong className="text-slate-200 mr-1.5">{sp.label}</strong>
                            <MathText text={sp.text} />
                          </div>
                        ))}
                      </div>
                    )}

                    {mcq && q.options ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {q.options.map((opt, oIdx) => {
                          const isChosen = selected === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() =>
                                setMcqSelections((prev) => ({ ...prev, [q.id]: oIdx }))
                              }
                              className={`text-left rounded-xl border px-3.5 py-2.5 text-sm transition flex items-start gap-2 ${
                                isChosen
                                  ? 'border-indigo-400 bg-indigo-600/25 text-white font-semibold'
                                  : 'border-slate-700 bg-slate-900/70 text-slate-200 hover:border-slate-500'
                              }`}
                            >
                              <span className="font-bold text-indigo-300 shrink-0">
                                ({String.fromCharCode(65 + oIdx)})
                              </span>
                              <MathText text={opt} />
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="space-y-2.5 pt-1">
                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              ['NOT_STARTED', 'Not Started'],
                              ['SOLVED_ON_PAPER', 'Solved on Paper'],
                              ['FLAGGED', 'Flag for Review'],
                            ] as const
                          ).map(([val, label]) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() =>
                                setWrittenStatus((prev) => ({ ...prev, [q.id]: val }))
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                wStatus === val
                                  ? val === 'SOLVED_ON_PAPER'
                                    ? 'border-emerald-500 bg-emerald-600/25 text-emerald-200'
                                    : val === 'FLAGGED'
                                      ? 'border-amber-500 bg-amber-600/25 text-amber-200'
                                      : 'border-slate-500 bg-slate-800 text-white'
                                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {val === 'FLAGGED' && <Flag className="w-3 h-3" />}
                              {label}
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={2}
                          value={scratchpad[q.id] || ''}
                          onChange={(e) =>
                            setScratchpad((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="Optional scratchpad / brief notes..."
                          className="w-full rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Prominent End-of-Paper Done Test Button */}
      <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-5 text-center space-y-3">
        <p className="text-xs sm:text-sm text-emerald-200">
          Finished writing your answers? Tap <strong>Done Test</strong> to unlock Strict Checker photo grading, Answer Key self-check, or A4 PDF print.
        </p>
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 px-8 py-3.5 text-base font-bold text-white shadow-lg transition"
        >
          <CheckCircle2 className="w-5 h-5" />
          Done Test
        </button>
      </div>

      {/* Sticky Bottom Bar */}
      <div className="no-print fixed bottom-[62px] left-0 right-0 z-30 bg-[#0B101C]/95 backdrop-blur border-t border-slate-800 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="text-xs text-slate-300 tabular-nums">
          <span className="text-indigo-300 font-semibold">{attemptedMcqs}/{mcqQuestions.length}</span> MCQs •{' '}
          <span className="text-emerald-300 font-semibold">{solvedWritten}/{writtenQuestions.length}</span> Paper •{' '}
          <span className="text-amber-300 font-semibold">{flaggedCount}</span> Flagged
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitToPreview}
            className="rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-medium text-slate-300"
          >
            Exit
          </button>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-bold text-white"
          >
            <CheckCircle2 className="w-4 h-4" />
            Done Test
          </button>
        </div>
      </div>

      {/* Question Palette Drawer */}
      {paletteOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#131B2E] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white">Question Palette</h3>
              <button type="button" onClick={() => setPaletteOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {paper.questions.map((q) => {
                const answered = mcqSelections[q.id] !== undefined || writtenStatus[q.id] === 'SOLVED_ON_PAPER';
                const flagged = writtenStatus[q.id] === 'FLAGGED';
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => scrollToQuestion(q.id)}
                    className={`rounded-xl py-2.5 text-sm font-bold tabular-nums border ${
                      flagged
                        ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                        : answered
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300'
                    }`}
                  >
                    Q{q.number}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Done Test Confirmation Summary */}
      <ConfirmModal
        open={confirmOpen}
        title="Finish & Complete Test?"
        description="Your attempt snapshot will be saved and you can immediately choose Strict Checker photo grading, Self-Check, or Print."
        confirmLabel="Confirm Done Test"
        onConfirm={finalizeAttempt}
        onCancel={() => setConfirmOpen(false)}
      >
        <div className="grid grid-cols-2 gap-2.5 text-center text-xs tabular-nums">
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <div className="text-lg font-bold text-indigo-300">{attemptedMcqs} / {mcqQuestions.length}</div>
            <div className="text-slate-400">MCQs Attempted</div>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <div className="text-lg font-bold text-emerald-300">{solvedWritten} / {writtenQuestions.length}</div>
            <div className="text-slate-400">Solved on Paper</div>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <div className="text-lg font-bold text-amber-300">{Math.max(0, unattemptedCount)}</div>
            <div className="text-slate-400">Unattempted</div>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <div className="text-lg font-bold text-white">{formatClock(totalSeconds - remainingSeconds)}</div>
            <div className="text-slate-400">Time Taken</div>
          </div>
        </div>
      </ConfirmModal>

      {/* Time's Up Auto-Modal */}
      <ConfirmModal
        open={timeUpModal}
        title="Time's Up! Pencils Down"
        description="Your countdown reached 00:00. All selected answers are preserved — tap below to open the Test Completed hub."
        confirmLabel="Open Test Completed Hub"
        cancelLabel="Review Time Over"
        onConfirm={finalizeAttempt}
        onCancel={() => setTimeUpModal(false)}
      />
    </div>
  );
};
