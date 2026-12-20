import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  FileText,
  PlusSquare,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type {
  ActiveTab,
  ApiHealthStatus,
  AppSettings,
  CompressedPhoto,
  DifficultyMode,
  ExtractedNotesResult,
  GradedReport,
  GradingStrictness,
  LaunchMode,
  Question,
  SectionMixerItem,
  SourceMode,
  TestAttempt,
  TestPaper,
  ToastMessage,
} from './types';
import {
  DEFAULT_SETTINGS,
  db,
  ensureSeedData,
  exportVaultJson,
  importVaultJson,
} from './db/database';
import { DEMO_PAPERS, DEMO_REPORTS } from './data/samplePapers';
import {
  checkApiHealth,
  extractNotesFromPhotos,
  generateTestPaper,
  gradeAnswerSheets,
  regenerateSingleQuestion,
} from './services/apiClient';
import { TestBuilderView } from './components/TestBuilderView';
import { PaperEditorView } from './components/PaperEditorView';
import { ExamView } from './components/ExamView';
import { TestCompletedView } from './components/TestCompletedView';
import { TvModeOverlay } from './components/TvModeOverlay';
import { PrintSheetView, type PrintPacketMode } from './components/PrintSheetView';
import { GraderView } from './components/GraderView';
import { VaultView } from './components/VaultView';
import { SettingsView } from './components/SettingsView';
import { ToastContainer } from './components/Toast';

type TestSubMode = 'preview' | 'exam' | 'completed' | 'print';

export default function App(): React.ReactElement {
  const [activeTab, setActiveTab] = useState<ActiveTab>('test');
  const [testSubMode, setTestSubMode] = useState<TestSubMode>('preview');
  const [printInitialMode, setPrintInitialMode] = useState<PrintPacketMode>('paper');

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<ApiHealthStatus | null>(null);

  const [papers, setPapers] = useState<TestPaper[]>(DEMO_PAPERS);
  const [attempts, setAttempts] = useState<TestAttempt[]>([]);
  const [reports, setReports] = useState<GradedReport[]>(DEMO_REPORTS);

  const [activePaper, setActivePaper] = useState<TestPaper>(DEMO_PAPERS[0]);
  const [activeAttempt, setActiveAttempt] = useState<TestAttempt | null>(null);
  const [activeReport, setActiveReport] = useState<GradedReport | null>(DEMO_REPORTS[0]);

  const [photos, setPhotos] = useState<CompressedPhoto[]>([]);
  const [prefillInstructions, setPrefillInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // TV Mode overlay state
  const [tvOpen, setTvOpen] = useState(false);
  const [tvRemaining, setTvRemaining] = useState(2400);
  const [tvRunning, setTvRunning] = useState(false);
  const [tvHandlers, setTvHandlers] = useState<{
    toggle: () => void;
    done: () => void;
  }>({
    toggle: () => {},
    done: () => setTvOpen(false),
  });

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshHealth = useCallback(async () => {
    const res = await checkApiHealth();
    setHealth(res);
  }, []);

  // Load IndexedDB + health on mount
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      await ensureSeedData();
      try {
        const [savedPapers, savedAttempts, savedReports, savedSettings] = await Promise.all([
          db.papers.orderBy('createdAt').reverse().toArray(),
          db.attempts.orderBy('completedAt').reverse().toArray(),
          db.gradedReports.orderBy('gradedAt').reverse().toArray(),
          db.settings.get('default'),
        ]);
        if (!mounted) return;
        if (savedPapers.length > 0) {
          setPapers(savedPapers);
          setActivePaper(savedPapers[0]);
        }
        setAttempts(savedAttempts);
        if (savedReports.length > 0) {
          setReports(savedReports);
          setActiveReport(savedReports[0]);
        }
        if (savedSettings) setSettings(savedSettings);
      } catch {
        // Fallback to in-memory demo data
      }
      if (mounted) void refreshHealth();
    };
    void init();
    return () => {
      mounted = false;
    };
  }, [refreshHealth]);

  // Sync light/dark theme class safely
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
  }, [settings.theme]);

  const useByok = !health?.configured && settings.byokConfig.enabled && Boolean(settings.byokConfig.apiKey.trim());
  const modeLabel = health?.configured
    ? 'API CONNECTED'
    : useByok
      ? 'BYOK LOCAL'
      : 'DEMO MODE';

  const modeTone = health?.configured
    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
    : useByok
      ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
      : 'border-amber-500/40 bg-amber-500/15 text-amber-300';

  const updateSettings = (patch: Partial<AppSettings>): void => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void db.settings.put(next).catch(() => {});
      return next;
    });
  };

  const persistPaper = async (paper: TestPaper): Promise<void> => {
    setPapers((prev) => {
      const exists = prev.some((p) => p.id === paper.id);
      return exists ? prev.map((p) => (p.id === paper.id ? paper : p)) : [paper, ...prev];
    });
    setActivePaper(paper);
    try {
      await db.papers.put(paper);
    } catch {
      // ignore storage errors
    }
  };

  const handleExtractNotes = async (
    batchPhotos: CompressedPhoto[],
    subject: string
  ): Promise<ExtractedNotesResult | null> => {
    if (!health?.configured && !useByok) {
      pushToast('warning', 'Configure a server API key or enable BYOK in Settings to extract notes from photos.');
      return null;
    }
    setBusy(true);
    setProgressText('Reading photos...');
    try {
      const res = await extractNotesFromPhotos({
        photos: batchPhotos,
        subject,
        passcode: settings.defaultPasscode,
        useByok,
        byok: settings.byokConfig,
      });
      pushToast('success', `Extracted ${res.extractedTopics.length} topic(s). Review before generating.`);
      return res;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to extract notes.');
      return null;
    } finally {
      setBusy(false);
      setProgressText('');
    }
  };

  const handleGeneratePaper = async (params: {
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
  }): Promise<void> => {
    if (!health?.configured && !useByok) {
      pushToast('info', 'Running in Demo Mode — opening the sample paper so you can test every workflow.');
      setActivePaper(DEMO_PAPERS[0]);
      setActiveTab('test');
      setTestSubMode(params.launchMode === 'PRINT_FIRST' ? 'print' : 'preview');
      return;
    }
    if (!params.extractedNotesText && params.photos.length === 0) {
      pushToast('warning', 'Upload at least one textbook/note photo first (or click Try Sample Paper).');
      return;
    }

    setBusy(true);
    setProgressText('Compressing & reading pages...');
    try {
      const paper = await generateTestPaper({
        ...params,
        passcode: settings.defaultPasscode,
        useByok,
        byok: settings.byokConfig,
      });
      setProgressText('Verifying mark totals...');
      await persistPaper(paper);
      setActiveTab('test');
      setTestSubMode(params.launchMode === 'PRINT_FIRST' ? 'print' : 'preview');
      pushToast('success', `Generated "${paper.title}" (${paper.computedTotalMarks} Marks).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to generate test paper.');
    } finally {
      setBusy(false);
      setProgressText('');
    }
  };

  const handleRegenerateQuestion = async (q: Question): Promise<void> => {
    if (!health?.configured && !useByok) {
      pushToast('warning', 'Connect an API key or enable BYOK to regenerate individual questions.');
      return;
    }
    setRegeneratingId(q.id);
    try {
      const updated = await regenerateSingleQuestion({
        paper: activePaper,
        question: q,
        passcode: settings.defaultPasscode,
        useByok,
        byok: settings.byokConfig,
      });
      const nextQuestions = activePaper.questions.map((item) => (item.id === q.id ? updated : item));
      await persistPaper({ ...activePaper, questions: nextQuestions, updatedAt: new Date().toISOString() });
      pushToast('success', `Replaced Q${q.number}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to regenerate question.');
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleCompleteAttempt = async (attempt: TestAttempt): Promise<void> => {
    setActiveAttempt(attempt);
    setAttempts((prev) => [attempt, ...prev]);
    setTestSubMode('completed');
    try {
      await db.attempts.put(attempt);
    } catch {
      // ignore storage errors
    }
    pushToast('success', 'Test completed! Choose your next step below.');
  };

  const handleUpdateAttempt = (updated: TestAttempt): void => {
    setActiveAttempt(updated);
    setAttempts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    void db.attempts.put(updated).catch(() => {});
  };

  const handleGradePhotos = async (
    paper: TestPaper,
    sheetPhotos: CompressedPhoto[],
    strictness: GradingStrictness
  ): Promise<void> => {
    if (!health?.configured && !useByok) {
      pushToast('info', 'Demo Mode active — displaying sample Strict Checker report.');
      setActiveReport(DEMO_REPORTS[0]);
      return;
    }
    setBusy(true);
    try {
      const report = await gradeAnswerSheets({
        paper,
        photos: sheetPhotos,
        strictness,
        passcode: settings.defaultPasscode,
        useByok,
        byok: settings.byokConfig,
      });
      setActiveReport(report);
      setReports((prev) => [report, ...prev]);
      await db.gradedReports.put(report).catch(() => {});
      pushToast('success', `Graded: ${report.totalAwarded}/${report.totalMax} (${report.grade}).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Strict grading failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReportChange = (updated: GradedReport): void => {
    setActiveReport(updated);
    setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    void db.gradedReports.put(updated).catch(() => {});
  };

  const handleRetestWeakTopics = (weakTopics: string[]): void => {
    const promptText = `Focus strictly on weak topics from previous attempt: ${weakTopics.join(', ')}. Include conceptual traps and numericals with SI units.`;
    setPrefillInstructions(promptText);
    setActiveTab('create');
    pushToast('info', 'Pre-filled Test Builder with your weak topics.');
  };

  const handleExportBackup = async (): Promise<void> => {
    try {
      const json = await exportVaultJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `test-yourself-vault-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast('success', 'Vault backup exported (BYOK secrets excluded).');
    } catch {
      pushToast('error', 'Failed to export backup.');
    }
  };

  const handleImportBackup = async (file: File): Promise<void> => {
    try {
      const text = await file.text();
      const res = await importVaultJson(text);
      const [p, r] = await Promise.all([
        db.papers.orderBy('createdAt').reverse().toArray(),
        db.gradedReports.orderBy('gradedAt').reverse().toArray(),
      ]);
      setPapers(p);
      setReports(r);
      pushToast('success', `Imported ${res.papersCount} paper(s) and ${res.reportsCount} report(s).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Invalid backup JSON.');
    }
  };

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'create', label: 'Create', icon: PlusSquare },
    { id: 'test', label: 'Test', icon: FileText },
    { id: 'vault', label: 'Vault', icon: Archive },
    { id: 'checker', label: 'Checker', icon: ShieldCheck },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className={`min-h-dvh flex flex-col ${settings.theme === 'light' ? 'bg-slate-100 text-slate-900' : 'bg-[#0B101C] text-slate-100'}`}>
      {/* Top Header */}
      <header className="no-print sticky top-0 z-40 border-b border-slate-800 bg-[#0B101C]/95 backdrop-blur px-4 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('test')}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center font-exam font-bold text-indigo-300 text-sm">
            TY
          </span>
          <div>
            <div className="font-exam font-bold tracking-[0.14em] text-white text-sm sm:text-base leading-none">
              TEST YOURSELF
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 hidden sm:block">
              Real-Exam Maker &amp; Strict Checker
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`rounded-full border px-2.5 py-1 text-[10px] sm:text-[11px] font-bold tracking-wider uppercase whitespace-nowrap ${modeTone}`}
        >
          {modeLabel}
        </button>
      </header>

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {/* Main Content */}
      <div className="flex-1 flex">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden lg:flex flex-col w-56 border-r border-slate-800/80 bg-[#0D1322] p-3 gap-1 shrink-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </aside>

        <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 pt-4 pb-20 lg:pb-8">
          {activeTab === 'create' && (
            <TestBuilderView
              photos={photos}
              onPhotosChange={setPhotos}
              compressionPreset={settings.compressionPreset}
              onCompressionPresetChange={(p) => updateSettings({ compressionPreset: p })}
              maxImages={health?.maxImages ?? 8}
              prefillInstructions={prefillInstructions}
              onClearPrefill={() => setPrefillInstructions('')}
              busy={busy}
              progressText={progressText}
              onGenerate={handleGeneratePaper}
              onExtractNotes={handleExtractNotes}
              onOpenDemoPaper={() => {
                setActivePaper(DEMO_PAPERS[0]);
                setActiveTab('test');
                setTestSubMode('preview');
              }}
            />
          )}

          {activeTab === 'test' && testSubMode === 'preview' && (
            <PaperEditorView
              paper={activePaper}
              onChange={(p) => void persistPaper(p)}
              onSaveToVault={() => {
                void persistPaper(activePaper);
                pushToast('success', 'Saved to Test Vault.');
              }}
              onStartDoTest={() => setTestSubMode('exam')}
              onOpenPrint={() => {
                setPrintInitialMode('paper');
                setTestSubMode('print');
              }}
              onOpenTvMode={() => {
                setTvRemaining(activePaper.durationMinutes * 60);
                setTvRunning(false);
                setTvHandlers({
                  toggle: () => setTvRunning((r) => !r),
                  done: () => {
                    setTvOpen(false);
                    setTestSubMode('exam');
                  },
                });
                setTvOpen(true);
              }}
              onRegenerateQuestion={handleRegenerateQuestion}
              regeneratingId={regeneratingId}
            />
          )}

          {activeTab === 'test' && testSubMode === 'exam' && (
            <ExamView
              paper={activePaper}
              audioMuted={settings.audioMuted}
              onToggleMute={() => updateSettings({ audioMuted: !settings.audioMuted })}
              onOpenTvMode={(rem, run, toggleFn, doneFn) => {
                setTvRemaining(rem);
                setTvRunning(run);
                setTvHandlers({
                  toggle: () => {
                    toggleFn();
                    setTvRunning((r) => !r);
                  },
                  done: () => {
                    setTvOpen(false);
                    doneFn();
                  },
                });
                setTvOpen(true);
              }}
              onCompleteAttempt={(a) => void handleCompleteAttempt(a)}
              onExitToPreview={() => setTestSubMode('preview')}
            />
          )}

          {activeTab === 'test' && testSubMode === 'completed' && activeAttempt && (
            <TestCompletedView
              paper={activePaper}
              attempt={activeAttempt}
              onUpdateAttempt={handleUpdateAttempt}
              onOpenStrictChecker={() => setActiveTab('checker')}
              onOpenPrint={() => {
                setPrintInitialMode('paper');
                setTestSubMode('print');
              }}
              onRetestWeakTopics={handleRetestWeakTopics}
            />
          )}

          {activeTab === 'test' && testSubMode === 'print' && (
            <PrintSheetView
              paper={activePaper}
              report={activeReport}
              initialMode={printInitialMode}
              onBack={() => setTestSubMode('preview')}
            />
          )}

          {activeTab === 'vault' && (
            <VaultView
              papers={papers}
              attempts={attempts}
              reports={reports}
              onOpenDoTest={(p) => {
                setActivePaper(p);
                setActiveTab('test');
                setTestSubMode('exam');
              }}
              onOpenPrint={(p) => {
                setActivePaper(p);
                setPrintInitialMode('paper');
                setActiveTab('test');
                setTestSubMode('print');
              }}
              onOpenChecker={(p) => {
                setActivePaper(p);
                setActiveTab('checker');
              }}
              onDuplicate={(p) => {
                const copy: TestPaper = {
                  ...p,
                  id: `paper-${Date.now()}`,
                  title: `${p.title} (Copy)`,
                  isDemo: false,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                };
                void persistPaper(copy);
                pushToast('success', 'Duplicated paper in Vault.');
              }}
              onDelete={(paperId) => {
                setPapers((prev) => prev.filter((p) => p.id !== paperId));
                void db.papers.delete(paperId).catch(() => {});
                pushToast('info', 'Deleted paper from Vault.');
              }}
            />
          )}

          {activeTab === 'checker' && (
            <GraderView
              papers={papers}
              selectedPaper={activePaper}
              onSelectPaper={setActivePaper}
              defaultStrictness={settings.defaultStrictness}
              compressionPreset={settings.compressionPreset}
              onCompressionPresetChange={(p) => updateSettings({ compressionPreset: p })}
              maxImages={health?.maxImages ?? 8}
              report={activeReport}
              onReportChange={handleReportChange}
              onGradePhotos={handleGradePhotos}
              onOpenSampleReport={() => setActiveReport(DEMO_REPORTS[0])}
              onRetestWeakTopics={handleRetestWeakTopics}
              onPrintResultCard={() => {
                setPrintInitialMode('result');
                setActiveTab('test');
                setTestSubMode('print');
              }}
              busy={busy}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              health={health}
              onUpdateSettings={updateSettings}
              onRefreshHealth={() => void refreshHealth()}
              onExportBackup={() => void handleExportBackup()}
              onImportBackup={(f) => void handleImportBackup(f)}
            />
          )}
        </main>
      </div>

      {/* Mobile 5-Tab Bottom Navigation */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-800 bg-[#0B101C]/95 backdrop-blur pb-safe">
        <div className="grid grid-cols-5 h-[58px]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition ${
                  active ? 'text-indigo-400' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* TV Dark Mode Fullscreen Overlay */}
      {tvOpen && (
        <TvModeOverlay
          paper={activePaper}
          remainingSeconds={tvRemaining}
          timerRunning={tvRunning}
          keyLocked={testSubMode === 'exam'}
          fontScale={settings.tvFontScale}
          onFontScaleChange={(scale) => updateSettings({ tvFontScale: scale })}
          onToggleTimer={tvHandlers.toggle}
          onDoneTest={tvHandlers.done}
          onExit={() => setTvOpen(false)}
        />
      )}
    </div>
  );
}
