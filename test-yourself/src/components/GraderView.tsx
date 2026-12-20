import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  CompressedPhoto,
  CompressionPreset,
  GradedReport,
  GradingStrictness,
  TestPaper,
} from '../types';
import { computeGradeAndBand } from '../utils/validateTest';
import { ImageUploader } from './ImageUploader';

interface GraderViewProps {
  papers: TestPaper[];
  selectedPaper: TestPaper | null;
  onSelectPaper: (paper: TestPaper) => void;
  defaultStrictness: GradingStrictness;
  compressionPreset: CompressionPreset;
  onCompressionPresetChange: (preset: CompressionPreset) => void;
  maxImages: number;
  report: GradedReport | null;
  onReportChange: (report: GradedReport) => void;
  onGradePhotos: (paper: TestPaper, photos: CompressedPhoto[], strictness: GradingStrictness) => Promise<void>;
  onOpenSampleReport: () => void;
  onRetestWeakTopics: (weakTopics: string[]) => void;
  onPrintResultCard: () => void;
  busy: boolean;
}

const STRICTNESS_OPTIONS: Array<{ value: GradingStrictness; label: string; desc: string }> = [
  {
    value: 'STRICT_BOARD',
    label: 'Strict Board (Default)',
    desc: 'Zero guesswork marks; deducts for missing keywords, SI units, signs, or skipped steps.',
  },
  {
    value: 'FAIR_TEACHER',
    label: 'Fair Teacher',
    desc: 'Balanced school marking scheme awarding fair step credit for valid reasoning.',
  },
  {
    value: 'LENIENT',
    label: 'Lenient',
    desc: 'Rewards core conceptual understanding; forgiving on minor phrasing slips.',
  },
];

export const GraderView: React.FC<GraderViewProps> = ({
  papers,
  selectedPaper,
  onSelectPaper,
  defaultStrictness,
  compressionPreset,
  onCompressionPresetChange,
  maxImages,
  report,
  onReportChange,
  onGradePhotos,
  onOpenSampleReport,
  onRetestWeakTopics,
  onPrintResultCard,
  busy,
}) => {
  const [photos, setPhotos] = useState<CompressedPhoto[]>([]);
  const [strictness, setStrictness] = useState<GradingStrictness>(defaultStrictness || 'STRICT_BOARD');

  const activePaper = selectedPaper || papers[0] || null;

  const overrideMark = (questionId: string, rawVal: number): void => {
    if (!report) return;
    const evaluations = report.evaluations.map((ev) => {
      if (ev.questionId !== questionId) return ev;
      const clamped = Math.max(0, Math.min(ev.maxMarks, Math.round(rawVal * 4) / 4));
      return {
        ...ev,
        awardedMarks: clamped,
        status: clamped === ev.maxMarks ? 'CORRECT' : clamped === 0 ? 'INCORRECT' : 'PARTIAL',
        manuallyOverridden: true,
      } as const;
    });
    const totalAwarded = Math.round(evaluations.reduce((s, e) => s + e.awardedMarks, 0) * 100) / 100;
    const percentage = report.totalMax > 0 ? Math.round((totalAwarded / report.totalMax) * 1000) / 10 : 0;
    const { grade, band } = computeGradeAndBand(percentage);
    onReportChange({
      ...report,
      evaluations,
      totalAwarded,
      percentage,
      grade,
      band,
    });
  };

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-400" />
            Strict Checker — Answer-Sheet Grader
          </h2>
          <p className="text-xs text-slate-400">
            Upload handwritten answer photos and grade strictly against the locked marking rubric.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSampleReport}
          className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 px-3 py-2 text-xs font-semibold text-indigo-200"
        >
          View Demo Report
        </button>
      </div>

      {/* Linked Paper & Strictness Selector */}
      <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-4 space-y-4">
        <label className="block space-y-1 text-xs">
          <span className="text-slate-300 font-medium">Linked Question Paper</span>
          <select
            value={activePaper?.id || ''}
            onChange={(e) => {
              const found = papers.find((p) => p.id === e.target.value);
              if (found) onSelectPaper(found);
            }}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            {papers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.subject} • {p.computedTotalMarks} Marks)
              </option>
            ))}
          </select>
        </label>

        <div className="space-y-2">
          <span className="text-xs font-medium text-slate-300">Grading Strictness</span>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {STRICTNESS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStrictness(opt.value)}
                className={`text-left rounded-xl border p-3 transition ${
                  strictness === opt.value
                    ? 'border-indigo-500 bg-indigo-600/20 text-white'
                    : 'border-slate-800 bg-slate-900/70 text-slate-300'
                }`}
              >
                <div className="text-xs font-bold">{opt.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Answer-Sheet Photo Uploader */}
      <ImageUploader
        photos={photos}
        onChange={setPhotos}
        preset={compressionPreset}
        onPresetChange={onCompressionPresetChange}
        maxImages={maxImages}
        title="Upload Student Answer-Sheet Photos"
        subtitle="Tip: Enable Ink Boost for dim or pencil-written pages. Out-of-order answers are matched automatically."
      />

      <button
        type="button"
        disabled={busy || !activePaper || photos.length === 0}
        onClick={() => activePaper && void onGradePhotos(activePaper, photos, strictness)}
        className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-6 py-3.5 text-base font-bold text-white shadow-lg transition"
      >
        <Sparkles className="w-5 h-5" />
        {busy ? 'Strictly Checking Answer Sheets...' : `Grade Strictly (${strictness.replace('_', ' ')})`}
      </button>

      {/* Graded Report Output */}
      {report && (
        <div className="space-y-4 pt-2">
          {/* Prominent Grade Stamp */}
          <div className="rounded-2xl border-2 border-indigo-500/60 bg-gradient-to-br from-[#16213B] to-[#0F172A] p-5 text-center space-y-2 shadow-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-200">
              <Award className="w-3.5 h-3.5" />
              Official Grade Stamp • {report.strictness.replace('_', ' ')}
              {report.isDemo ? ' (Demo)' : ''}
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold text-white tabular-nums">
              {report.totalAwarded} / {report.totalMax} &nbsp;•&nbsp; {report.percentage}% &nbsp;•&nbsp; Grade {report.grade}
            </div>
            <div className="text-sm font-semibold text-emerald-300">{report.band}</div>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">{report.overallSummary}</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              {report.weakTopics.length > 0 && (
                <button
                  type="button"
                  onClick={() => onRetestWeakTopics(report.weakTopics)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-bold text-white"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retest Weak Topics
                </button>
              )}
              <button
                type="button"
                onClick={onPrintResultCard}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Graded Result Card
              </button>
            </div>
          </div>

          {/* Strengths / Weak Topics */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4 space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">Strengths</h4>
              <ul className="text-xs text-slate-200 list-disc list-inside space-y-1">
                {report.strengths.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
            <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4 space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-rose-300">Weak Topics</h4>
              <div className="flex flex-wrap gap-1.5">
                {report.weakTopics.map((w, i) => (
                  <span key={i} className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-2 py-0.5 text-xs text-rose-200">
                    {w}
                  </span>
                ))}
              </div>
              {report.nextRevisionActions.length > 0 && (
                <ul className="text-xs text-slate-300 list-disc list-inside space-y-0.5 pt-1">
                  {report.nextRevisionActions.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              )}
            </div>
          </div>

          {/* Per-Question Strict Evaluations */}
          <div className="space-y-3">
            {report.evaluations.map((ev) => {
              const badgeTone =
                ev.status === 'CORRECT'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : ev.status === 'PARTIAL'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : ev.status === 'UNCLEAR'
                      ? 'bg-slate-700/50 text-slate-200 border-slate-600'
                      : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

              return (
                <div key={ev.questionId} className="rounded-2xl border border-slate-800 bg-[#131B2E] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-indigo-400">Q{ev.questionNumber}</span>
                      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${badgeTone}`}>
                        {ev.status}
                      </span>
                      <span className="text-[11px] text-slate-400">{ev.topicTag}</span>
                      <span className="text-[10px] rounded bg-slate-800 px-1.5 py-0.5 text-slate-400">
                        Conf: {ev.confidence}
                      </span>
                      {ev.manuallyOverridden && (
                        <span className="text-[10px] rounded bg-indigo-500/20 border border-indigo-400/40 px-1.5 py-0.5 text-indigo-200">
                          Edited manually
                        </span>
                      )}
                    </div>

                    {/* Inline Manual Mark Override */}
                    <div className="flex items-center gap-1.5 text-xs tabular-nums">
                      <span className="text-slate-400">Marks:</span>
                      <input
                        type="number"
                        min={0}
                        max={ev.maxMarks}
                        step={0.25}
                        value={ev.awardedMarks}
                        onChange={(e) => overrideMark(ev.questionId, Number(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center font-bold text-white"
                      />
                      <span className="text-slate-300 font-semibold">/ {ev.maxMarks}</span>
                    </div>
                  </div>

                  {ev.transcribedSnippet && (
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5 text-xs text-slate-300 italic">
                      Read from sheet: "{ev.transcribedSnippet}"
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {ev.earnedPoints.length > 0 && (
                      <div className="rounded-xl bg-emerald-950/25 border border-emerald-500/30 p-2.5 space-y-0.5">
                        <div className="font-semibold text-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Earned
                        </div>
                        <ul className="list-disc list-inside text-emerald-100/90">
                          {ev.earnedPoints.map((p, i) => <li key={i}>{p}</li>)}
                        </ul>
                      </div>
                    )}
                    {ev.missedPoints.length > 0 && (
                      <div className="rounded-xl bg-rose-950/25 border border-rose-500/30 p-2.5 space-y-0.5">
                        <div className="font-semibold text-rose-300">Deducted / Missing</div>
                        <ul className="list-disc list-inside text-rose-100/90">
                          {ev.missedPoints.map((p, i) => <li key={i}>{p}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-300">
                    <strong className="text-slate-200">Teacher Remark:</strong> {ev.teacherRemark}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
