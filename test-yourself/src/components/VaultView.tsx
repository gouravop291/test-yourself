import React, { useState } from 'react';
import {
  Camera,
  Copy,
  Play,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import type { GradedReport, TestAttempt, TestPaper } from '../types';

interface VaultViewProps {
  papers: TestPaper[];
  attempts: TestAttempt[];
  reports: GradedReport[];
  onOpenDoTest: (paper: TestPaper) => void;
  onOpenPrint: (paper: TestPaper) => void;
  onOpenChecker: (paper: TestPaper) => void;
  onDuplicate: (paper: TestPaper) => void;
  onDelete: (paperId: string) => void;
}

export const VaultView: React.FC<VaultViewProps> = ({
  papers,
  attempts,
  reports,
  onOpenDoTest,
  onOpenPrint,
  onOpenChecker,
  onDuplicate,
  onDelete,
}) => {
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');

  const subjects = ['ALL', ...Array.from(new Set(papers.map((p) => p.subject)))];

  const filtered = papers.filter((p) => {
    const matchesSub = subjectFilter === 'ALL' || p.subject === subjectFilter;
    const q = query.trim().toLowerCase();
    const matchesQ = !q || p.title.toLowerCase().includes(q) || p.subject.toLowerCase().includes(q);
    return matchesSub && matchesQ;
  });

  const allScores = [
    ...reports.map((r) => r.percentage),
    ...attempts.filter((a) => a.percentage !== undefined).map((a) => a.percentage as number),
  ];
  const avgScore = allScores.length
    ? Math.round((allScores.reduce((s, n) => s + n, 0) / allScores.length) * 10) / 10
    : 0;
  const bestScore = allScores.length ? Math.max(...allScores) : 0;

  const weakTopicCounts = new Map<string, number>();
  reports.forEach((r) =>
    r.weakTopics.forEach((t) => weakTopicCounts.set(t, (weakTopicCounts.get(t) || 0) + 1))
  );
  const frequentWeak = Array.from(weakTopicCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([t]) => t);

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h2 className="text-xl font-bold text-white">Test Vault &amp; History</h2>
        <p className="text-xs text-slate-400">Saved locally in IndexedDB — works offline anytime.</p>
      </div>

      {/* Score Progression Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-3.5">
          <div className="text-[11px] text-slate-400">Saved Papers</div>
          <div className="text-2xl font-bold text-white mt-0.5">{papers.length}</div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-3.5">
          <div className="text-[11px] text-slate-400">Checks / Attempts</div>
          <div className="text-2xl font-bold text-indigo-300 mt-0.5">{attempts.length + reports.length}</div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-3.5">
          <div className="text-[11px] text-slate-400">Average Score</div>
          <div className="text-2xl font-bold text-emerald-300 mt-0.5">{avgScore}%</div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-3.5">
          <div className="text-[11px] text-slate-400">Best Score</div>
          <div className="text-2xl font-bold text-amber-300 mt-0.5">{bestScore}%</div>
        </div>
      </div>

      {frequentWeak.length > 0 && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 px-3.5 py-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-rose-300">Frequent Weak Topics:</span>
          {frequentWeak.map((t) => (
            <span key={t} className="rounded-md bg-rose-950/60 border border-rose-500/40 px-2 py-0.5 text-rose-200">
              {t}
            </span>
          ))}
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search papers by title or subject..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950/80 pl-9 pr-3 py-2 text-sm text-white"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
        >
          {subjects.map((s) => (
            <option key={s} value={s}>{s === 'ALL' ? 'All Subjects' : s}</option>
          ))}
        </select>
      </div>

      {/* Saved Paper Cards */}
      <div className="space-y-3">
        {filtered.map((p) => (
          <div
            key={p.id}
            className="rounded-2xl border border-slate-800 bg-[#131B2E] p-4 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-white text-base">{p.title}</h3>
                  {p.isDemo && (
                    <span className="rounded bg-indigo-500/20 border border-indigo-400/40 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">
                      DEMO
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                  {p.subject} • {p.classLevel} • {p.computedTotalMarks} Marks • {p.durationMinutes} min • {p.questions.length} Qs
                </p>
              </div>
              <span className="text-[11px] text-slate-500">{p.examDate}</span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenDoTest(p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-bold text-white"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Do Test
              </button>
              <button
                type="button"
                onClick={() => onOpenPrint(p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200"
              >
                <Printer className="w-3.5 h-3.5" />
                View / Print
              </button>
              <button
                type="button"
                onClick={() => onOpenChecker(p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-medium text-indigo-200"
              >
                <Camera className="w-3.5 h-3.5" />
                Strict Checker
              </button>
              <button
                type="button"
                onClick={() => onDuplicate(p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 px-2.5 py-2 text-xs text-slate-300"
                title="Duplicate paper"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(p.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/30 px-2.5 py-2 text-xs text-rose-300"
                title="Delete paper"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
            No saved papers match your search.
          </div>
        )}
      </div>
    </div>
  );
};
