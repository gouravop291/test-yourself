import React, { useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import type { GradedReport, TestPaper } from '../types';
import { RealPaperSheet } from './RealPaperSheet';

export type PrintPacketMode = 'paper' | 'key' | 'combined' | 'result';

interface PrintSheetViewProps {
  paper: TestPaper;
  report?: GradedReport | null;
  initialMode?: PrintPacketMode;
  onBack: () => void;
}

export const PrintSheetView: React.FC<PrintSheetViewProps> = ({
  paper,
  report,
  initialMode = 'paper',
  onBack,
}) => {
  const [packetMode, setPacketMode] = useState<PrintPacketMode>(initialMode);
  const [density, setDensity] = useState<'compact' | 'standard' | 'large'>('standard');
  const [showWritingLines, setShowWritingLines] = useState(false);
  const [showScoreBox, setShowScoreBox] = useState(true);
  const [showRubric, setShowRubric] = useState(true);
  const [bannerOverride, setBannerOverride] = useState('TEST YOURSELF');

  return (
    <div className="space-y-4 pb-10">
      {/* Controls (Hidden in print) */}
      <div className="no-print rounded-2xl border border-slate-800 bg-[#131B2E] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-bold text-white"
          >
            <Printer className="w-4 h-4" />
            Print / Save A4 PDF
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Mobile tip: In the print dialog, choose <strong className="text-slate-200">"Save as PDF"</strong> with A4 paper size.
        </p>

        {/* Packet Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              ['paper', 'Original Paper Only'],
              ['key', 'Answer Key Only'],
              ['combined', 'Combined Packet'],
              ['result', 'Graded Result Card'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              disabled={mode === 'result' && !report}
              onClick={() => setPacketMode(mode)}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                packetMode === mode
                  ? 'border-indigo-500 bg-indigo-600/20 text-white'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">Title Banner</span>
            <input
              type="text"
              value={bannerOverride}
              onChange={(e) => setBannerOverride(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Print Density</span>
            <select
              value={density}
              onChange={(e) => setDensity(e.target.value as 'compact' | 'standard' | 'large')}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
            >
              <option value="compact">Compact</option>
              <option value="standard">Standard</option>
              <option value="large">Large Print</option>
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-3 pt-4">
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showWritingLines}
                onChange={(e) => setShowWritingLines(e.target.checked)}
                className="accent-indigo-600"
              />
              Lined Space
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showScoreBox}
                onChange={(e) => setShowScoreBox(e.target.checked)}
                className="accent-indigo-600"
              />
              Score Box
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showRubric}
                onChange={(e) => setShowRubric(e.target.checked)}
                className="accent-indigo-600"
              />
              Rubric
            </label>
          </div>
        </div>
      </div>

      {/* Rendered A4 Sheets */}
      {(packetMode === 'paper' || packetMode === 'combined') && (
        <RealPaperSheet
          paper={paper}
          showScoreBox={showScoreBox}
          showWritingLines={showWritingLines}
          density={density}
          showAnswerKey={false}
          bannerOverride={bannerOverride}
        />
      )}

      {(packetMode === 'key' || packetMode === 'combined') && (
        <div className={packetMode === 'combined' ? 'print-break-before mt-6' : ''}>
          <RealPaperSheet
            paper={{ ...paper, examSubtitle: `${paper.examSubtitle} — OFFICIAL ANSWER KEY` }}
            showScoreBox={false}
            showWritingLines={false}
            density={density}
            showAnswerKey
            showMarkingRubric={showRubric}
            bannerOverride={bannerOverride}
          />
        </div>
      )}

      {packetMode === 'result' && report && (
        <article className="print-sheet-wrapper font-exam bg-white text-black rounded-xl border border-slate-300 shadow-lg max-w-4xl mx-auto p-6 sm:p-8 space-y-5">
          <header className="text-center border-b-2 border-black pb-3">
            <h1 className="text-3xl font-bold tracking-[0.14em] uppercase">{bannerOverride || 'TEST YOURSELF'}</h1>
            <p className="text-sm font-semibold mt-1">GRADED REPORT CARD — {paper.title}</p>
            <p className="text-xs text-neutral-700 mt-0.5">
              {paper.classLevel} • {paper.subject} • Graded: {new Date(report.gradedAt).toLocaleDateString()} • Mode: {report.strictness}
            </p>
          </header>

          <div className="border-2 border-black p-4 text-center bg-neutral-50 print-avoid-break">
            <div className="text-xs uppercase font-bold tracking-widest text-neutral-600">Official Grade Stamp</div>
            <div className="text-2xl sm:text-3xl font-bold mt-1 tabular-nums">
              {report.totalAwarded} / {report.totalMax} &nbsp;•&nbsp; {report.percentage}% &nbsp;•&nbsp; Grade {report.grade}
            </div>
            <div className="text-xs font-semibold uppercase tracking-wide mt-1">{report.band}</div>
          </div>

          <p className="text-sm leading-relaxed">{report.overallSummary}</p>

          <table className="w-full border-collapse border border-black text-xs sm:text-[13px]">
            <thead>
              <tr className="bg-neutral-100">
                <th className="border border-black p-2 text-left">Q#</th>
                <th className="border border-black p-2 text-left">Topic</th>
                <th className="border border-black p-2 text-center">Marks</th>
                <th className="border border-black p-2 text-left">Status &amp; Remarks</th>
              </tr>
            </thead>
            <tbody>
              {report.evaluations.map((ev) => (
                <tr key={ev.questionId} className="print-avoid-break">
                  <td className="border border-black p-2 font-bold">Q{ev.questionNumber}</td>
                  <td className="border border-black p-2">{ev.topicTag}</td>
                  <td className="border border-black p-2 text-center font-bold tabular-nums">
                    {ev.awardedMarks} / {ev.maxMarks}
                  </td>
                  <td className="border border-black p-2 space-y-0.5">
                    <div className="font-semibold">{ev.status}</div>
                    <div>{ev.teacherRemark}</div>
                    {ev.missedPoints.length > 0 && (
                      <div className="text-neutral-700 italic">Deducted: {ev.missedPoints.join('; ')}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs print-avoid-break">
            <div className="border border-black p-3">
              <h3 className="font-bold uppercase mb-1">Strengths</h3>
              <ul className="list-disc list-inside space-y-0.5">
                {report.strengths.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
            <div className="border border-black p-3">
              <h3 className="font-bold uppercase mb-1">Focus Areas / Weak Topics</h3>
              <ul className="list-disc list-inside space-y-0.5">
                {report.weakTopics.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          </div>
        </article>
      )}
    </div>
  );
};
