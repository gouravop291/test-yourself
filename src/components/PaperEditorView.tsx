import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  Tv,
} from 'lucide-react';
import type { Question, TestPaper } from '../types';
import { validateTestPaper } from '../utils/validateTest';
import { RealPaperSheet } from './RealPaperSheet';

interface PaperEditorViewProps {
  paper: TestPaper;
  onChange: (paper: TestPaper) => void;
  onSaveToVault: () => void;
  onStartDoTest: () => void;
  onOpenPrint: () => void;
  onOpenTvMode: () => void;
  onRegenerateQuestion: (q: Question) => Promise<void>;
  regeneratingId: string | null;
}

export const PaperEditorView: React.FC<PaperEditorViewProps> = ({
  paper,
  onChange,
  onSaveToVault,
  onStartDoTest,
  onOpenPrint,
  onOpenTvMode,
  onRegenerateQuestion,
  regeneratingId,
}) => {
  const [editMode, setEditMode] = useState(false);
  const validation = validateTestPaper(paper);

  const renumber = (questions: Question[]): Question[] =>
    questions.map((q, idx) => ({ ...q, number: idx + 1 }));

  const updateQuestion = (qId: string, patch: Partial<Question>): void => {
    const questions = paper.questions.map((q) => (q.id === qId ? { ...q, ...patch } : q));
    const computed = Math.round(questions.reduce((s, q) => s + q.marks, 0) * 100) / 100;
    onChange({
      ...paper,
      questions,
      computedTotalMarks: computed,
      updatedAt: new Date().toISOString(),
    });
  };

  const moveQuestion = (idx: number, dir: -1 | 1): void => {
    const target = idx + dir;
    if (target < 0 || target >= paper.questions.length) return;
    const copy = [...paper.questions];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    onChange({ ...paper, questions: renumber(copy), updatedAt: new Date().toISOString() });
  };

  const deleteQuestion = (qId: string): void => {
    const filtered = renumber(paper.questions.filter((q) => q.id !== qId));
    const computed = Math.round(filtered.reduce((s, q) => s + q.marks, 0) * 100) / 100;
    onChange({
      ...paper,
      questions: filtered,
      computedTotalMarks: computed,
      updatedAt: new Date().toISOString(),
    });
  };

  const addManualQuestion = (): void => {
    const secId = paper.sections[0]?.id || 'sec-a';
    const nextNum = paper.questions.length + 1;
    const newQ: Question = {
      id: `q-manual-${Date.now()}`,
      number: nextNum,
      sectionId: secId,
      type: 'SHORT_QA',
      marks: 2,
      topicTag: paper.subject,
      difficultyTag: 'STANDARD',
      questionText: 'Enter your question text here.',
      correctAnswer: 'Enter ideal model answer here.',
      markingPoints: [{ point: 'Key concept stated accurately', marks: 2 }],
    };
    const next = [...paper.questions, newQ];
    onChange({
      ...paper,
      questions: next,
      computedTotalMarks: Math.round(next.reduce((s, q) => s + q.marks, 0) * 100) / 100,
      updatedAt: new Date().toISOString(),
    });
    setEditMode(true);
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Crisp Primary Action Strip */}
      <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">{paper.title}</h2>
            <p className="text-xs text-slate-400 tabular-nums">
              {paper.subject} • {paper.classLevel} • {paper.computedTotalMarks} Marks • {paper.durationMinutes} min
            </p>
          </div>
          {!validation.valid && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/50 px-2.5 py-1 text-xs font-semibold text-rose-300">
              <AlertTriangle className="w-3.5 h-3.5" />
              Marks: {validation.computedTotalMarks} / {paper.requestedTotalMarks}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={onStartDoTest}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-bold text-white transition"
          >
            <Play className="w-4 h-4 fill-current" />
            Do Test (Locked Key)
          </button>
          <button
            type="button"
            onClick={onOpenPrint}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-100 transition"
          >
            <Printer className="w-4 h-4" />
            View / Print Original Paper
          </button>
          <button
            type="button"
            onClick={onOpenTvMode}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-200 transition"
          >
            <Tv className="w-4 h-4" />
            TV Dark Mode
          </button>
          <button
            type="button"
            onClick={onSaveToVault}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 px-4 py-2.5 text-sm font-semibold text-emerald-200 transition"
          >
            <Save className="w-4 h-4" />
            Save to Vault
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditMode(false)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                !editMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-300'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Original Paper Preview
            </button>
            <button
              type="button"
              onClick={() => setEditMode(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                editMode ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-300'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              Quick-Fix Editor
            </button>
          </div>
          {editMode && (
            <button
              type="button"
              onClick={addManualQuestion}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-indigo-300"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Question
            </button>
          )}
        </div>
      </div>

      {!editMode ? (
        <RealPaperSheet paper={paper} showScoreBox />
      ) : (
        <div className="space-y-4">
          {/* Header Metadata Editor */}
          <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Exam Subtitle</span>
              <input
                type="text"
                value={paper.examSubtitle}
                onChange={(e) => onChange({ ...paper, examSubtitle: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Class / Section</span>
              <input
                type="text"
                value={paper.classLevel}
                onChange={(e) => onChange({ ...paper, classLevel: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Subject</span>
              <input
                type="text"
                value={paper.subject}
                onChange={(e) => onChange({ ...paper, subject: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Date</span>
              <input
                type="date"
                value={paper.examDate}
                onChange={(e) => onChange({ ...paper, examDate: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Time Allowed (Minutes)</span>
              <input
                type="number"
                value={paper.durationMinutes}
                onChange={(e) => onChange({ ...paper, durationMinutes: Number(e.target.value) || 30 })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white"
              />
            </label>
          </div>

          {/* Question Cards */}
          {paper.questions.map((q, idx) => (
            <div
              key={q.id}
              className="rounded-2xl border border-slate-800 bg-[#131B2E] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-indigo-300 text-sm">Q{q.number}</span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">{q.type}</span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-400">{q.topicTag}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={q.marks}
                    onChange={(e) => updateQuestion(q.id, { marks: Math.max(0.5, Number(e.target.value) || 1) })}
                    className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center text-xs text-white tabular-nums"
                  />
                  <button
                    type="button"
                    disabled={regeneratingId === q.id}
                    onClick={() => void onRegenerateQuestion(q)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2 py-1 text-xs text-indigo-300"
                    title="Regenerate this question"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${regeneratingId === q.id ? 'animate-spin' : ''}`} />
                    Regen
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveQuestion(idx, -1)}
                    className="p-1.5 rounded-lg bg-slate-800 disabled:opacity-30 text-slate-200"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === paper.questions.length - 1}
                    onClick={() => moveQuestion(idx, 1)}
                    className="p-1.5 rounded-lg bg-slate-800 disabled:opacity-30 text-slate-200"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteQuestion(q.id)}
                    className="p-1.5 rounded-lg bg-rose-950/60 text-rose-300 hover:bg-rose-900/70"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <textarea
                value={q.questionText}
                onChange={(e) => updateQuestion(q.id, { questionText: e.target.value })}
                rows={2}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 p-2.5 text-sm text-white"
              />

              {q.options && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oIdx) => (
                    <div key={oIdx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${q.id}`}
                        checked={q.correctOptionIndex === oIdx}
                        onChange={() => updateQuestion(q.id, { correctOptionIndex: oIdx as 0 | 1 | 2 | 3 })}
                        className="accent-emerald-500"
                      />
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const nextOpts = [...(q.options ?? ['', '', '', ''])] as [string, string, string, string];
                          nextOpts[oIdx] = e.target.value;
                          updateQuestion(q.id, { options: nextOpts });
                        }}
                        className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  ))}
                </div>
              )}

              <label className="block space-y-1 text-xs">
                <span className="text-slate-400">Model Answer (Hidden during Do Test)</span>
                <textarea
                  value={q.correctAnswer}
                  onChange={(e) => updateQuestion(q.id, { correctAnswer: e.target.value })}
                  rows={2}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/70 p-2 text-xs text-slate-200"
                />
              </label>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
