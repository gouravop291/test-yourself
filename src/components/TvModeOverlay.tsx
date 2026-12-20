import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  X,
} from 'lucide-react';
import type { TestPaper } from '../types';
import { MathText } from '../utils/mathText';

interface TvModeOverlayProps {
  paper: TestPaper;
  remainingSeconds: number;
  timerRunning: boolean;
  keyLocked: boolean;
  fontScale: number;
  onFontScaleChange: (scale: number) => void;
  onToggleTimer: () => void;
  onDoneTest: () => void;
  onExit: () => void;
}

const SCALES = [100, 125, 150, 175, 200];

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const TvModeOverlay: React.FC<TvModeOverlayProps> = ({
  paper,
  remainingSeconds,
  timerRunning,
  keyLocked,
  fontScale,
  onFontScaleChange,
  onToggleTimer,
  onDoneTest,
  onExit,
}) => {
  const [layout, setLayout] = useState<'focus' | 'scroll'>('focus');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const q = paper.questions[currentIdx];

  const toggleFullscreen = async (): Promise<void> => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen blocked or unsupported
    }
  };

  // Screen Wake Lock while TV mode is active
  useEffect(() => {
    let sentinel: { release: () => Promise<void> } | null = null;
    const acquire = async (): Promise<void> => {
      try {
        const nav = navigator as unknown as {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          sentinel = await nav.wakeLock.request('screen');
        }
      } catch {
        // unsupported
      }
    };
    void acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release().catch(() => {});
    };
  }, []);

  // Keyboard & TV Remote Bindings
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        setCurrentIdx((i) => Math.min(paper.questions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        setCurrentIdx((i) => Math.max(0, i - 1));
      } else if (e.key === ' ') {
        e.preventDefault();
        onToggleTimer();
      } else if (e.key === '+' || e.key === '=') {
        onFontScaleChange(Math.min(200, fontScale + 25));
      } else if (e.key === '-' || e.key === '_') {
        onFontScaleChange(Math.max(100, fontScale - 25));
      } else if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      } else if (e.key === 'Escape') {
        onExit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paper.questions.length, fontScale, onFontScaleChange, onToggleTimer, onExit]);

  return (
    <div className="no-print fixed inset-0 z-50 tv-obsidian flex flex-col">
      {/* Slim TV Chrome */}
      <header className="px-4 sm:px-6 py-3 border-b border-slate-800 bg-[#080B12] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-exam font-bold tracking-[0.14em] text-indigo-400 text-sm sm:text-base whitespace-nowrap">
            TEST YOURSELF
          </span>
          <span className="text-slate-600 hidden sm:inline">|</span>
          <span className="text-slate-200 font-semibold truncate max-w-[200px] sm:max-w-xs text-sm">
            {paper.title}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={onToggleTimer}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xl sm:text-2xl font-bold tabular-nums text-white"
          >
            {timerRunning ? <Pause className="w-4 h-4 text-amber-400" /> : <Play className="w-4 h-4 text-emerald-400" />}
            {formatClock(remainingSeconds)}
          </button>

          <span className="text-xs sm:text-sm font-semibold text-slate-300 tabular-nums">
            Q {currentIdx + 1}/{paper.questions.length}
          </span>

          {keyLocked && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-500/30 px-2 py-1 text-xs text-amber-300">
              <Lock className="w-3.5 h-3.5" />
            </span>
          )}

          <div className="hidden md:flex items-center gap-1">
            {SCALES.map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => onFontScaleChange(sc)}
                className={`px-2 py-1 rounded-lg text-xs font-semibold tabular-nums ${
                  fontScale === sc ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400'
                }`}
              >
                {sc}%
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setLayout((l) => (l === 'focus' ? 'scroll' : 'focus'))}
            className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200"
          >
            {layout === 'focus' ? 'Board Scroll' : 'Focus Card'}
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-200"
            title="Toggle Fullscreen (F)"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onDoneTest}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs sm:text-sm font-bold text-white"
          >
            <CheckCircle2 className="w-4 h-4" />
            Done Test
          </button>

          <button
            type="button"
            onClick={onExit}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Exit TV Mode (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Body */}
      <main
        className="flex-1 overflow-y-auto p-5 sm:p-10"
        style={{ fontSize: `${(fontScale / 100) * 1.15}rem`, lineHeight: 1.7 }}
      >
        {layout === 'focus' && q ? (
          <div className="max-w-5xl mx-auto tv-card border rounded-3xl p-6 sm:p-10 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <span className="text-indigo-400 font-bold tracking-wide">
                Question {q.number}
              </span>
              <span className="rounded-xl bg-indigo-500/20 border border-indigo-500/40 px-4 py-1 font-bold tabular-nums text-indigo-200">
                [{q.marks} {q.marks === 1 ? 'Mark' : 'Marks'}]
              </span>
            </div>

            <div className="text-slate-100 font-medium">
              <MathText text={q.questionText} />
            </div>

            {q.subParts && q.subParts.length > 0 && (
              <div className="pl-6 space-y-3 text-slate-200">
                {q.subParts.map((sp, i) => (
                  <div key={i}>
                    <strong className="text-indigo-300 mr-2">{sp.label}</strong>
                    <MathText text={sp.text} />
                  </div>
                ))}
              </div>
            )}

            {q.options && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {q.options.map((opt, oIdx) => (
                  <div
                    key={oIdx}
                    className="rounded-2xl border border-slate-700 bg-slate-900/70 px-5 py-4 text-slate-100"
                  >
                    <strong className="text-indigo-400 mr-2">
                      ({String.fromCharCode(65 + oIdx)})
                    </strong>
                    <MathText text={opt} />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-5xl mx-auto space-y-6">
            {paper.questions.map((item) => (
              <div key={item.id} className="tv-card border rounded-2xl p-6 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="text-slate-100">
                    <strong className="text-indigo-400 mr-2">Q{item.number}.</strong>
                    <MathText text={item.questionText} />
                  </div>
                  <span className="font-bold tabular-nums text-indigo-300 shrink-0">
                    [{item.marks}]
                  </span>
                </div>
                {item.options && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-6 text-slate-300">
                    {item.options.map((opt, oIdx) => (
                      <div key={oIdx}>
                        ({String.fromCharCode(65 + oIdx)}) <MathText text={opt} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {layout === 'focus' && (
        <footer className="px-6 py-4 border-t border-slate-800 bg-[#080B12] flex items-center justify-between">
          <button
            type="button"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-30 px-5 py-3 text-base font-semibold text-white"
          >
            <ChevronLeft className="w-5 h-5" /> Previous
          </button>
          <span className="text-xs text-slate-500 hidden sm:inline">
            Arrows: Navigate • Space: Pause/Resume • +/-: Zoom • F: Fullscreen • Esc: Exit
          </span>
          <button
            type="button"
            disabled={currentIdx >= paper.questions.length - 1}
            onClick={() => setCurrentIdx((i) => Math.min(paper.questions.length - 1, i + 1))}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 px-5 py-3 text-base font-semibold text-white"
          >
            Next <ChevronRight className="w-5 h-5" />
          </button>
        </footer>
      )}
    </div>
  );
};
