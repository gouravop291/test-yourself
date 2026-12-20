import React, { useEffect, useState } from 'react';
import {
  Clock,
  FileText,
  Scale,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  CompressedPhoto,
  CompressionPreset,
  DifficultyMode,
  ExtractedNotesResult,
  LaunchMode,
  SectionMixerItem,
  SourceMode,
  TestPaper,
} from '../types';
import {
  MIXER_PRESETS,
  autoBalanceMixer,
  createDefaultMixer,
  suggestDurationMinutes,
} from '../utils/validateTest';
import { ImageUploader } from './ImageUploader';
import { ExtractedNotesReview } from './ExtractedNotesReview';

interface TestBuilderViewProps {
  photos: CompressedPhoto[];
  onPhotosChange: (photos: CompressedPhoto[]) => void;
  compressionPreset: CompressionPreset;
  onCompressionPresetChange: (preset: CompressionPreset) => void;
  maxImages: number;
  prefillInstructions?: string;
  onClearPrefill?: () => void;
  busy: boolean;
  progressText: string;
  onGenerate: (params: {
    photos: CompressedPhoto[];
    extractedNotesText?: string;
    title: string;
    examSubtitle: string;
    subject: string;
    classLevel: string;
    examDate: string;
    language: TestPaper['language'];
    requestedTotalMarks: number;
    durationMinutes: number;
    difficulty: DifficultyMode;
    sourceMode: SourceMode;
    launchMode: LaunchMode;
    negativeMarkingPerWrongMcq: number;
    customInstructions: string;
    sections: SectionMixerItem[];
  }) => Promise<void>;
  onExtractNotes: (photos: CompressedPhoto[], subject: string) => Promise<ExtractedNotesResult | null>;
  onOpenDemoPaper: () => void;
}

const SUBJECTS = [
  'Science',
  'Physics',
  'Chemistry',
  'Biology',
  'Mathematics',
  'Social Science',
  'Economics / Commerce',
  'Computer / IT',
  'English',
  'Custom',
];

const MARK_PILLS = [10, 20, 30, 40, 50, 80];
const DURATION_PILLS = [15, 30, 45, 60, 90, 120, 180];

export const TestBuilderView: React.FC<TestBuilderViewProps> = ({
  photos,
  onPhotosChange,
  compressionPreset,
  onCompressionPresetChange,
  maxImages,
  prefillInstructions,
  onClearPrefill,
  busy,
  progressText,
  onGenerate,
  onExtractNotes,
  onOpenDemoPaper,
}) => {
  const [title, setTitle] = useState('Chapter Practice Paper');
  const [examSubtitle, setExamSubtitle] = useState('Chapter Practice Examination');
  const [subject, setSubject] = useState('Science');
  const [customSubject, setCustomSubject] = useState('');
  const [classLevel, setClassLevel] = useState('Class 9 — B');
  const [examDate, setExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [language, setLanguage] = useState<TestPaper['language']>('English');
  const [totalMarks, setTotalMarks] = useState(20);
  const [durationMinutes, setDurationMinutes] = useState(40);
  const [difficulty, setDifficulty] = useState<DifficultyMode>('STANDARD');
  const [sourceMode, setSourceMode] = useState<SourceMode>('STRICT_SOURCE');
  const [launchMode, setLaunchMode] = useState<LaunchMode>('LOCKED_EXAM');
  const [negativeMarking, setNegativeMarking] = useState(0);
  const [customInstructions, setCustomInstructions] = useState('');
  const [previewNotesFirst, setPreviewNotesFirst] = useState(false);
  const [mixer, setMixer] = useState<SectionMixerItem[]>(() => createDefaultMixer());

  const [extractedNotes, setExtractedNotes] = useState<ExtractedNotesResult | null>(null);
  const [editableNotesText, setEditableNotesText] = useState('');

  useEffect(() => {
    if (prefillInstructions) {
      setCustomInstructions(prefillInstructions);
      onClearPrefill?.();
    }
  }, [prefillInstructions, onClearPrefill]);

  const effectiveSubject = subject === 'Custom' ? customSubject.trim() || 'General' : subject;
  const allocatedMarks = Math.round(
    mixer.reduce((s, item) => (item.enabled ? s + item.count * item.marksPerQuestion : s), 0) * 100
  ) / 100;
  const isBalanced = Math.abs(allocatedMarks - totalMarks) < 0.01;

  const updateSection = (id: string, patch: Partial<SectionMixerItem>): void => {
    setMixer((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const applyPreset = (presetId: string): void => {
    const p = MIXER_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setTotalMarks(p.totalMarks);
    setDurationMinutes(p.duration);
    setMixer((prev) =>
      prev.map((s) => {
        const cfg = p.counts[s.id];
        if (!cfg) return s;
        return {
          ...s,
          enabled: cfg.enabled,
          count: cfg.count,
          marksPerQuestion: cfg.marks,
        };
      })
    );
  };

  const formatExtractedNotes = (n: ExtractedNotesResult): string => {
    const lines: string[] = [];
    for (const t of n.extractedTopics) {
      lines.push(`## ${t.title}${t.pageRef ? ` (${t.pageRef})` : ''}\n${t.summary}`);
    }
    if (n.keyFormulas.length) {
      lines.push(`## Key Formulas\n${n.keyFormulas.map((f) => `- ${f}`).join('\n')}`);
    }
    if (n.keyDefinitions.length) {
      lines.push(`## Key Definitions\n${n.keyDefinitions.map((d) => `- ${d}`).join('\n')}`);
    }
    return lines.join('\n\n');
  };

  const handleStartExtract = async (): Promise<void> => {
    const result = await onExtractNotes(photos, effectiveSubject);
    if (result) {
      setExtractedNotes(result);
      setEditableNotesText(formatExtractedNotes(result));
    }
  };

  const handleSubmit = async (): Promise<void> => {
    if (previewNotesFirst && photos.length > 0 && !extractedNotes) {
      await handleStartExtract();
      return;
    }
    await onGenerate({
      photos,
      extractedNotesText: extractedNotes ? editableNotesText : undefined,
      title: title.trim() || `${effectiveSubject} Practice Paper`,
      examSubtitle: examSubtitle.trim() || 'Chapter Practice Examination',
      subject: effectiveSubject,
      classLevel: classLevel.trim() || 'Class 9 — B',
      examDate,
      language,
      requestedTotalMarks: totalMarks,
      durationMinutes,
      difficulty,
      sourceMode,
      launchMode,
      negativeMarkingPerWrongMcq: negativeMarking,
      customInstructions: customInstructions.trim(),
      sections: mixer,
    });
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Intro Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Create Exam Paper</h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Upload textbook or note photos, tune marks &amp; difficulty, and generate a board-style paper.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenDemoPaper}
          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 px-3 py-2 text-xs font-semibold text-indigo-200 transition"
        >
          <FileText className="w-3.5 h-3.5" />
          Try Sample Paper
        </button>
      </div>

      {/* Step 1: Photos */}
      <ImageUploader
        photos={photos}
        onChange={onPhotosChange}
        preset={compressionPreset}
        onPresetChange={onCompressionPresetChange}
        maxImages={maxImages}
        onSuggestTwoStep={() => {
          setPreviewNotesFirst(true);
          void handleStartExtract();
        }}
      />

      {extractedNotes && (
        <ExtractedNotesReview
          notes={extractedNotes}
          editableText={editableNotesText}
          onEditableTextChange={setEditableNotesText}
          busy={busy}
          onCancel={() => setExtractedNotes(null)}
          onGenerateFromNotes={() => void handleSubmit()}
        />
      )}

      {/* Step 2: Core Exam Controls */}
      <div className="rounded-2xl border border-slate-800 bg-[#131B2E]/90 p-4 space-y-4">
        <h3 className="font-semibold text-white text-base">Exam Details &amp; Settings</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="text-slate-300 font-medium">Paper Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Atoms & Molecules"
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-300 font-medium">Exam Subtitle</span>
            <input
              type="text"
              value={examSubtitle}
              onChange={(e) => setExamSubtitle(e.target.value)}
              placeholder="Unit Test / Mock Test"
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-300 font-medium">Subject</span>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          {subject === 'Custom' ? (
            <label className="space-y-1 text-xs">
              <span className="text-slate-300 font-medium">Custom Subject Name</span>
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder="Enter subject"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
          ) : (
            <label className="space-y-1 text-xs">
              <span className="text-slate-300 font-medium">Class / Section</span>
              <input
                type="text"
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                placeholder="Class 9 — B"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
          )}
          <label className="space-y-1 text-xs">
            <span className="text-slate-300 font-medium">Exam Date</span>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-300 font-medium">Language</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as TestPaper['language'])}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="English">English</option>
              <option value="Hinglish">Hinglish</option>
              <option value="Hindi (Devanagari)">Hindi (Devanagari)</option>
            </select>
          </label>
        </div>

        {/* Marks & Duration */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">Total Marks (5–100)</span>
              <input
                type="number"
                min={5}
                max={100}
                value={totalMarks}
                onChange={(e) => setTotalMarks(Math.max(5, Math.min(100, Number(e.target.value) || 20)))}
                className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-right text-sm font-semibold text-white tabular-nums"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MARK_PILLS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTotalMarks(m)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold tabular-nums border transition ${
                    totalMarks === m
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-slate-300 font-medium">Duration (Minutes)</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDurationMinutes(suggestDurationMinutes(totalMarks))}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[11px] text-indigo-300"
                >
                  <Clock className="w-3 h-3" /> Auto
                </button>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Math.max(5, Math.min(240, Number(e.target.value) || 30)))}
                  className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-right text-sm font-semibold text-white tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_PILLS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDurationMinutes(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums border transition ${
                    durationMinutes === d
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {d}m
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Difficulty, Source Guardrail & Launch Mode */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Difficulty Mode</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['EASY', 'Easy'],
                  ['STANDARD', 'Standard'],
                  ['HARD', 'Hard'],
                  ['EXAM_TOUGH', 'Exam Tough'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDifficulty(val)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    difficulty === val
                      ? 'bg-indigo-600/90 border-indigo-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Source Guardrail</span>
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => setSourceMode('STRICT_SOURCE')}
                className={`text-left px-2.5 py-1.5 rounded-lg text-xs border transition ${
                  sourceMode === 'STRICT_SOURCE'
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200 font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                Strict Source (Photos Only)
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('SOURCE_PLUS_RELATED')}
                className={`text-left px-2.5 py-1.5 rounded-lg text-xs border transition ${
                  sourceMode === 'SOURCE_PLUS_RELATED'
                    ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-200 font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                Source + Related Variations
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Default Launch Mode</span>
            <div className="flex flex-col gap-1.5">
              {(
                [
                  ['LOCKED_EXAM', 'Locked Exam (Do Test Ready)'],
                  ['PAPER_AND_KEY', 'Revision (Paper + Key)'],
                  ['PRINT_FIRST', 'Print / Save PDF First'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setLaunchMode(val)}
                  className={`text-left px-2.5 py-1.5 rounded-lg text-xs border transition ${
                    launchMode === val
                      ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-200 font-semibold'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Step 3: Question-Type Mixer */}
      <div className="rounded-2xl border border-slate-800 bg-[#131B2E]/90 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-white text-base">Section &amp; Question Mixer</h3>
            <p className="text-xs text-slate-400">Toggle sections, adjust counts/marks, or pick a preset.</p>
          </div>
          <button
            type="button"
            onClick={() => setMixer((prev) => autoBalanceMixer(prev, totalMarks))}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-indigo-300"
          >
            <Scale className="w-3.5 h-3.5" />
            Auto-Balance to {totalMarks}
          </button>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap gap-1.5">
          {MIXER_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Live Mark Balance Bar */}
        <div
          className={`rounded-xl border p-3 flex items-center justify-between text-xs sm:text-sm tabular-nums font-semibold ${
            isBalanced
              ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
              : allocatedMarks < totalMarks
                ? 'border-amber-500/40 bg-amber-950/40 text-amber-300'
                : 'border-rose-500/40 bg-rose-950/40 text-rose-300'
          }`}
        >
          <span>Allocated: {allocatedMarks} / {totalMarks} marks</span>
          <span>
            {isBalanced
              ? 'Exact Match'
              : allocatedMarks < totalMarks
                ? `${totalMarks - allocatedMarks} marks short`
                : `${allocatedMarks - totalMarks} marks over`}
          </span>
        </div>

        {/* Mixer Rows */}
        <div className="space-y-2.5">
          {mixer.map((sec) => (
            <div
              key={sec.id}
              className={`rounded-xl border p-3 transition ${
                sec.enabled
                  ? 'border-slate-700 bg-slate-900/75'
                  : 'border-slate-800/80 bg-slate-950/40 opacity-60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-[200px]">
                  <input
                    type="checkbox"
                    checked={sec.enabled}
                    onChange={(e) => updateSection(sec.id, { enabled: e.target.checked })}
                    className="w-4 h-4 rounded accent-indigo-600"
                  />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Section {sec.code} — {sec.title}
                    </div>
                    <div className="text-[11px] text-slate-400">{sec.instructions}</div>
                  </div>
                </label>

                <div className="flex items-center gap-2 text-xs tabular-nums">
                  <label className="flex items-center gap-1">
                    <span className="text-slate-400">Qty</span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      disabled={!sec.enabled}
                      value={sec.count}
                      onChange={(e) => updateSection(sec.id, { count: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-14 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center text-white"
                    />
                  </label>
                  <span className="text-slate-500">×</span>
                  <label className="flex items-center gap-1">
                    <span className="text-slate-400">Marks</span>
                    <input
                      type="number"
                      min={0.5}
                      max={10}
                      step={0.5}
                      disabled={!sec.enabled}
                      value={sec.marksPerQuestion}
                      onChange={(e) =>
                        updateSection(sec.id, { marksPerQuestion: Math.max(0.5, Number(e.target.value) || 1) })
                      }
                      className="w-14 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center text-white"
                    />
                  </label>
                  <span className="min-w-[44px] text-right font-semibold text-indigo-300">
                    = {sec.enabled ? sec.count * sec.marksPerQuestion : 0}m
                  </span>
                </div>
              </div>

              {sec.enabled && sec.id === 'sec-a' && (
                <div className="mt-2.5 pt-2 border-t border-slate-800 flex flex-wrap items-center gap-4 text-xs text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(sec.includeAssertionReason)}
                      onChange={(e) => updateSection(sec.id, { includeAssertionReason: e.target.checked })}
                      className="accent-indigo-600"
                    />
                    Include Assertion–Reason
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <span>Negative Marking:</span>
                    <select
                      value={negativeMarking}
                      onChange={(e) => setNegativeMarking(Number(e.target.value))}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-0.5 text-white"
                    >
                      <option value={0}>None (0)</option>
                      <option value={0.25}>-0.25 per wrong</option>
                      <option value={1}>-1 per wrong</option>
                    </select>
                  </label>
                </div>
              )}

              {sec.enabled && sec.id === 'sec-b' && (
                <div className="mt-2.5 pt-2 border-t border-slate-800 text-xs text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(sec.includeWithReason)}
                      onChange={(e) => updateSection(sec.id, { includeWithReason: e.target.checked })}
                      className="accent-indigo-600"
                    />
                    Ask "with brief reason" on objective items
                  </label>
                </div>
              )}
            </div>
          ))}
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-slate-300 font-medium">Custom Instructions (Optional)</span>
          <textarea
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
            rows={2}
            placeholder="e.g., Focus on numerical problems and avoid repeating Page 1 definitions."
            className="w-full rounded-xl border border-slate-700 bg-slate-950/70 p-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </label>

        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={previewNotesFirst}
            onChange={(e) => setPreviewNotesFirst(e.target.checked)}
            className="w-4 h-4 accent-indigo-600"
          />
          Preview Extracted Topics First (Two-Step Mode for large or messy handwriting)
        </label>
      </div>

      {/* Primary Generate Button */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSubmit()}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-indigo-950/60 transition"
        >
          {busy ? (
            <>
              <Sparkles className="w-5 h-5 animate-pulse" />
              {progressText || 'Generating Test Paper...'}
            </>
          ) : (
            <>
              <Wand2 className="w-5 h-5" />
              {previewNotesFirst && photos.length > 0 && !extractedNotes
                ? 'Extract Notes First'
                : 'Generate Real Exam Paper'}
            </>
          )}
        </button>
      </div>
    </div>
  );
};
