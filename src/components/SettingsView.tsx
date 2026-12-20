import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sun,
  Upload,
} from 'lucide-react';
import type { ApiHealthStatus, AppSettings, CompressionPreset, GradingStrictness } from '../types';
import { COMPRESSION_PRESETS } from '../utils/imageCompressor';

interface SettingsViewProps {
  settings: AppSettings;
  health: ApiHealthStatus | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRefreshHealth: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

const GEMINI_FALLBACK_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-2.5-flash-lite',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  health,
  onUpdateSettings,
  onRefreshHealth,
  onExportBackup,
  onImportBackup,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [draftKey, setDraftKey] = useState(settings.byokConfig.apiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleSaveKey = (): void => {
    const clean = draftKey.trim();
    onUpdateSettings({
      byokConfig: {
        ...settings.byokConfig,
        enabled: true,
        provider: 'gemini',
        apiKey: clean,
        model: settings.byokConfig.model || 'gemini-4-hydrogen',
      },
    });
    setSaveMsg(clean ? 'Key saved locally! Status switched to BYOK LOCAL.' : 'Key cleared.');
    window.setTimeout(() => setSaveMsg(''), 4000);
  };

  const handleTestKey = async (): Promise<void> => {
    const clean = (draftKey || settings.byokConfig.apiKey).trim();
    if (!clean) {
      setTestResult({ ok: false, msg: 'Paste your Gemini API key first.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    const models = Array.from(
      new Set([settings.byokConfig.model || 'gemini-4-hydrogen', ...GEMINI_FALLBACK_MODELS])
    );

    for (const model of models) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(clean)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
            }),
          }
        );
        if (res.ok) {
          onUpdateSettings({
            byokConfig: {
              ...settings.byokConfig,
              enabled: true,
              provider: 'gemini',
              apiKey: clean,
              model,
            },
          });
          setTestResult({ ok: true, msg: `Connected & saved! Active model: ${model}` });
          setTesting(false);
          return;
        }
        if (res.status === 401 || res.status === 403) {
          setTestResult({ ok: false, msg: 'Invalid API key (401/403). Double-check your Gemini key.' });
          setTesting(false);
          return;
        }
      } catch {
        // try next fallback model
      }
    }
    setTestResult({ ok: false, msg: 'Could not reach any Gemini fallback model. Check internet/quota.' });
    setTesting(false);
  };

  return (
    <div className="space-y-5 pb-10 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-white">Settings &amp; API Status</h2>
        <p className="text-xs text-slate-400">
          Configure server passcode, compression defaults, strictness, local BYOK fallback, and backups.
        </p>
      </div>

      {/* Gemini API Key (Local BYOK) — Placed at top for instant setup */}
      <div className="rounded-2xl border border-indigo-500/40 bg-[#131B2E] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-white text-sm flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-400" />
            Gemini API Key (Auto-Fallback Enabled)
          </h3>
          <input
            type="checkbox"
            checked={settings.byokConfig.enabled}
            onChange={(e) =>
              onUpdateSettings({
                byokConfig: { ...settings.byokConfig, enabled: e.target.checked },
              })
            }
            className="w-4 h-4 accent-indigo-600"
          />
        </div>

        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-2.5 text-[11px] text-amber-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Stored locally in this browser only — avoid using on shared devices. Auto-switches across Gemini versions if one hits quota or stops.</span>
        </div>

        <div className="space-y-2">
          <label className="block text-xs text-slate-300 font-medium">Paste Your Gemini API Key</label>
          <div className="flex items-center gap-2">
            <input
              type={showKey ? 'text' : 'password'}
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="AIza..."
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              className="p-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200"
              title={showKey ? 'Hide key' : 'Show key'}
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleSaveKey}
              className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-bold text-white transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              Save API Key
            </button>
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTestKey()}
              className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/50 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-emerald-200 transition"
            >
              <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
              {testing ? 'Testing...' : 'Test & Connect'}
            </button>
          </div>

          {saveMsg && (
            <div className="text-xs font-semibold text-emerald-300 pt-1">{saveMsg}</div>
          )}
          {testResult && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                testResult.ok
                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
              }`}
            >
              {testResult.msg}
            </div>
          )}
        </div>
      </div>

      {/* Server API Health */}
      <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-white text-sm">Vercel API Proxy Health</h3>
          <button
            type="button"
            onClick={onRefreshHealth}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs text-slate-200"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Recheck
          </button>
        </div>
        <div className="text-xs text-slate-300 space-y-1">
          <div>
            Server Status:{' '}
            <strong className={health?.configured ? 'text-emerald-400' : 'text-amber-300'}>
              {health?.configured ? 'API CONNECTED' : 'Not configured on server'}
            </strong>
          </div>
          <div>Provider: {health?.provider ?? 'gemini'}</div>
          <div>Passcode required: {health?.requiresPasscode ? 'Yes' : 'No'}</div>
          <div>Max images per request: {health?.maxImages ?? 8}</div>
        </div>
        <label className="block space-y-1 text-xs pt-1">
          <span className="text-slate-300 font-medium">Optional Shared App Passcode</span>
          <input
            type="password"
            value={settings.defaultPasscode}
            onChange={(e) => onUpdateSettings({ defaultPasscode: e.target.value })}
            placeholder="Sent as x-app-passcode header"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
        </label>
      </div>

      {/* Preferences */}
      <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-4 space-y-4">
        <h3 className="font-semibold text-white text-sm">Defaults &amp; Appearance</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-300 font-medium">Default Compression Preset</span>
            <select
              value={settings.compressionPreset}
              onChange={(e) => onUpdateSettings({ compressionPreset: e.target.value as CompressionPreset })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              {(Object.keys(COMPRESSION_PRESETS) as CompressionPreset[]).map((k) => (
                <option key={k} value={k}>{COMPRESSION_PRESETS[k].label}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-300 font-medium">Default Grading Strictness</span>
            <select
              value={settings.defaultStrictness}
              onChange={(e) => onUpdateSettings({ defaultStrictness: e.target.value as GradingStrictness })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="STRICT_BOARD">Strict Board (Default)</option>
              <option value="FAIR_TEACHER">Fair Teacher</option>
              <option value="LENIENT">Lenient</option>
            </select>
          </label>
        </div>
        <button
          type="button"
          onClick={() => onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200"
        >
          {settings.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-indigo-400" />}
          Switch to {settings.theme === 'dark' ? 'Light' : 'Dark'} Mode
        </button>
      </div>

      {/* Backup & Restore */}
      <div className="rounded-2xl border border-slate-800 bg-[#131B2E] p-4 space-y-3">
        <h3 className="font-semibold text-white text-sm">Backup &amp; Restore Vault (JSON)</h3>
        <p className="text-xs text-slate-400">BYOK secrets and passcodes are automatically excluded from backups.</p>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-2 text-xs font-semibold text-white"
          >
            <Download className="w-4 h-4" />
            Export Vault JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-2 text-xs font-semibold text-white"
          >
            <Upload className="w-4 h-4" />
            Import Backup JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportBackup(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </div>
  );
};
