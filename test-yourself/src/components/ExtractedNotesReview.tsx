import React from 'react';
import { AlertTriangle, Check, Sparkles } from 'lucide-react';
import type { ExtractedNotesResult } from '../types';

interface ExtractedNotesReviewProps {
  notes: ExtractedNotesResult;
  editableText: string;
  onEditableTextChange: (text: string) => void;
  onGenerateFromNotes: () => void;
  onCancel: () => void;
  busy: boolean;
}

export const ExtractedNotesReview: React.FC<ExtractedNotesReviewProps> = ({
  notes,
  editableText,
  onEditableTextChange,
  onGenerateFromNotes,
  onCancel,
  busy,
}) => {
  return (
    <div className="rounded-2xl border border-indigo-500/40 bg-[#131B2E] p-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            Two-Step Notes Review
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Verify or edit the extracted chapter text before generating the exam paper.
          </p>
        </div>
      </div>

      {notes.legibilityWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 p-3 space-y-1">
          <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            Legibility Warnings
          </div>
          <ul className="text-xs text-amber-200 list-disc list-inside space-y-0.5">
            {notes.legibilityWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <textarea
        value={editableText}
        onChange={(e) => onEditableTextChange(e.target.value)}
        rows={10}
        className="w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-200"
        >
          Back
        </button>
        <button
          type="button"
          disabled={busy || editableText.trim().length < 20}
          onClick={onGenerateFromNotes}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white"
        >
          <Check className="w-4 h-4" />
          {busy ? 'Generating Paper...' : 'Generate Paper from Notes'}
        </button>
      </div>
    </div>
  );
};
