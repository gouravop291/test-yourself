import React, { useRef } from 'react';
import {
  Download,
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

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  health,
  onUpdateSettings,
  onRefreshHealth,
  onExportBackup,
  onImportBackup,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="space-y-5 pb-10 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-white">Settings &amp; API Status</h2>
        <p className="text-xs text-slate-400">
          Configure server passcode, compression defaults, strictness, local BYOK fallback, and backups.
        </p>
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
            Status:{' '}
            <strong className={health?.configured ? 'text-emerald-400' : 'text-amber-300'}>
              {health?.configured ? 'API CONNECTED' : 'DEMO MODE (Server key not detected)'}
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

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200"
          >
            {settings.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-indigo-400" />}
            Switch to {settings.theme === 'dark' ? 'Light' : 'Dark'} Mode
          </button>
        </div>
      </div>

      {/* Optional BYOK Local Fallback */}
      <div className="rounded-2xl border border-amber-500/30 bg-[#131B2E] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-white text-sm flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-amber-400" />
            Bring Your Own Key (BYOK Local Fallback)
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
          <span>Stored locally in this browser only — avoid using on shared devices. Server proxy is preferred whenever configured.</span>
        </div>

        {settings.byokConfig.enabled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-300">Provider</span>
              <select
                value={settings.byokConfig.provider}
                onChange={(e) =>
                  onUpdateSettings({
                    byokConfig: {
                      ...settings.byokConfig,
                      provider: e.target.value as 'gemini' | 'openai-compatible',
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="gemini">Gemini</option>
                <option value="openai-compatible">OpenAI-Compatible</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300">Model ID</span>
              <input
                type="text"
                value={settings.byokConfig.model}
                onChange={(e) =>
                  onUpdateSettings({
                    byokConfig: { ...settings.byokConfig, model: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-300">Local API Key</span>
              <input
                type="password"
                value={settings.byokConfig.apiKey}
                onChange={(e) =>
                  onUpdateSettings({
                    byokConfig: { ...settings.byokConfig, apiKey: e.target.value },
                  })
                }
                placeholder="Enter key stored only on this device"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
          </div>
        )}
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
