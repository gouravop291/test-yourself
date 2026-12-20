import Dexie, { type Table } from 'dexie';
import type { AppSettings, GradedReport, TestAttempt, TestPaper } from '../types';
import { DEMO_PAPERS, DEMO_REPORTS } from '../data/samplePapers';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  defaultPasscode: '',
  compressionPreset: 'balanced',
  tvFontScale: 125,
  audioMuted: false,
  theme: 'dark',
  defaultStrictness: 'STRICT_BOARD',
  byokConfig: {
    enabled: false,
    provider: 'gemini',
    apiKey: '',
    model: 'gemini-2.5-flash',
    openaiBaseUrl: 'https://api.openai.com/v1',
  },
};

class TestYourselfDB extends Dexie {
  papers!: Table<TestPaper, string>;
  attempts!: Table<TestAttempt, string>;
  gradedReports!: Table<GradedReport, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('test_yourself_vault_v1');
    this.version(1).stores({
      papers: 'id, subject, createdAt',
      attempts: 'id, paperId, completedAt',
      gradedReports: 'id, paperId, gradedAt',
      settings: 'id',
    });
  }
}

export const db = new TestYourselfDB();

export async function ensureSeedData(): Promise<void> {
  try {
    const count = await db.papers.count();
    if (count === 0) {
      await db.papers.bulkPut(DEMO_PAPERS);
    }
    const reportCount = await db.gradedReports.count();
    if (reportCount === 0) {
      await db.gradedReports.bulkPut(DEMO_REPORTS);
    }
    const existingSettings = await db.settings.get('default');
    if (!existingSettings) {
      await db.settings.put(DEFAULT_SETTINGS);
    }
  } catch {
    // IndexedDB unavailable (private browsing fallback handled in App)
  }
}

export interface VaultBackupPayload {
  app: 'test-yourself';
  exportedAt: string;
  schemaVersion: number;
  papers: TestPaper[];
  attempts: TestAttempt[];
  gradedReports: GradedReport[];
  settings?: Partial<AppSettings>;
}

/**
 * Exports all Vault data as JSON, explicitly stripping BYOK API keys for safety.
 */
export async function exportVaultJson(): Promise<string> {
  const [papers, attempts, gradedReports, settings] = await Promise.all([
    db.papers.toArray().catch(() => DEMO_PAPERS),
    db.attempts.toArray().catch(() => []),
    db.gradedReports.toArray().catch(() => DEMO_REPORTS),
    db.settings.get('default').catch(() => DEFAULT_SETTINGS),
  ]);

  const safeSettings = settings
    ? {
        ...settings,
        defaultPasscode: '',
        byokConfig: {
          enabled: false,
          provider: settings.byokConfig.provider,
          apiKey: '',
          model: settings.byokConfig.model,
          openaiBaseUrl: settings.byokConfig.openaiBaseUrl,
        },
      }
    : undefined;

  const payload: VaultBackupPayload = {
    app: 'test-yourself',
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    papers,
    attempts,
    gradedReports,
    settings: safeSettings,
  };

  return JSON.stringify(payload, null, 2);
}

export async function importVaultJson(jsonText: string): Promise<{ papersCount: number; reportsCount: number }> {
  const parsed = JSON.parse(jsonText) as Partial<VaultBackupPayload>;
  if (!parsed || !Array.isArray(parsed.papers)) {
    throw new Error('Invalid backup file: missing papers array.');
  }

  const validPapers = parsed.papers.filter(
    (p): p is TestPaper => Boolean(p && typeof p.id === 'string' && Array.isArray(p.questions))
  );
  const validAttempts = Array.isArray(parsed.attempts)
    ? parsed.attempts.filter((a): a is TestAttempt => Boolean(a && typeof a.id === 'string'))
    : [];
  const validReports = Array.isArray(parsed.gradedReports)
    ? parsed.gradedReports.filter((r): r is GradedReport => Boolean(r && typeof r.id === 'string'))
    : [];

  if (validPapers.length > 0) await db.papers.bulkPut(validPapers);
  if (validAttempts.length > 0) await db.attempts.bulkPut(validAttempts);
  if (validReports.length > 0) await db.gradedReports.bulkPut(validReports);

  return { papersCount: validPapers.length, reportsCount: validReports.length };
}
