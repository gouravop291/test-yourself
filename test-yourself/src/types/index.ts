export type DifficultyMode = 'EASY' | 'STANDARD' | 'HARD' | 'EXAM_TOUGH';
export type SourceMode = 'STRICT_SOURCE' | 'SOURCE_PLUS_RELATED';
export type LaunchMode = 'LOCKED_EXAM' | 'PAPER_AND_KEY' | 'PRINT_FIRST';
export type GradingStrictness = 'LENIENT' | 'FAIR_TEACHER' | 'STRICT_BOARD';
export type CompressionPreset = 'balanced' | 'clarity' | 'compact';
export type QuestionType =
  | 'MCQ'
  | 'ASSERTION_REASON'
  | 'ONE_WORD'
  | 'FILL_BLANK'
  | 'TRUE_FALSE'
  | 'SHORT_QA'
  | 'LONG_QA'
  | 'NUMERICAL'
  | 'CASE_STUDY';

export type ActiveTab = 'create' | 'test' | 'vault' | 'checker' | 'settings';

export interface SubPart {
  label: string;
  text: string;
  marks?: number;
}

export interface MarkingPoint {
  point: string;
  marks: number;
}

export interface Question {
  id: string;
  number: number;
  sectionId: string;
  type: QuestionType;
  marks: number;
  topicTag: string;
  difficultyTag: 'EASY' | 'STANDARD' | 'HARD';
  questionText: string;
  subParts?: SubPart[];
  options?: [string, string, string, string];
  correctOptionIndex?: 0 | 1 | 2 | 3;
  correctAnswer: string;
  markingPoints: MarkingPoint[];
  commonTrapHint?: string;
  sourceRef?: string;
  hasDiagramReference?: boolean;
}

export interface TestSection {
  id: string;
  code: string;
  title: string;
  instructions: string;
  questionType: QuestionType | 'MIXED';
}

export interface TestPaper {
  id: string;
  title: string;
  examSubtitle: string;
  subject: string;
  classLevel: string;
  examDate: string;
  language: 'English' | 'Hinglish' | 'Hindi (Devanagari)';
  difficulty: DifficultyMode;
  sourceMode: SourceMode;
  requestedTotalMarks: number;
  computedTotalMarks: number;
  durationMinutes: number;
  negativeMarkingPerWrongMcq: number;
  generalInstructions: string[];
  sections: TestSection[];
  questions: Question[];
  sourceNotesSummary?: string;
  legibilityWarnings?: string[];
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
  schemaVersion: number;
}

export type WrittenStatus = 'NOT_STARTED' | 'SOLVED_ON_PAPER' | 'FLAGGED';

export interface TestAttempt {
  id: string;
  paperId: string;
  paperTitle: string;
  startedAt: string;
  completedAt: string;
  timeTakenSeconds: number;
  mcqSelections: Record<string, number>;
  writtenStatus: Record<string, WrittenStatus>;
  scratchpad: Record<string, string>;
  selfCheckScores: Record<string, Record<number, number>>; // questionId -> markingPointIndex -> earned
  autoMcqScore: number;
  autoMcqMax: number;
  negativePenalty: number;
  totalSelfCheckedScore?: number;
  totalMax: number;
  percentage?: number;
  grade?: string;
}

export type EvalStatus = 'CORRECT' | 'PARTIAL' | 'INCORRECT' | 'UNATTEMPTED' | 'UNCLEAR';

export interface QuestionEvaluation {
  questionId: string;
  questionNumber: number;
  topicTag: string;
  maxMarks: number;
  awardedMarks: number;
  status: EvalStatus;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  transcribedSnippet: string;
  earnedPoints: string[];
  missedPoints: string[];
  teacherRemark: string;
  manuallyOverridden?: boolean;
}

export interface GradedReport {
  id: string;
  paperId: string;
  paperTitle: string;
  gradedAt: string;
  strictness: GradingStrictness;
  totalAwarded: number;
  totalMax: number;
  percentage: number;
  grade: string;
  band: string;
  overallSummary: string;
  strengths: string[];
  weakTopics: string[];
  nextRevisionActions: string[];
  evaluations: QuestionEvaluation[];
  isDemo?: boolean;
}

export interface CompressedPhoto {
  id: string;
  name: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  mimeType: string;
  rotation: number;
  inkBoost: boolean;
  dataUrl: string;
  originalFile?: File;
}

export interface SectionMixerItem {
  id: string;
  enabled: boolean;
  code: string;
  title: string;
  instructions: string;
  questionType: QuestionType;
  count: number;
  marksPerQuestion: number;
  includeAssertionReason?: boolean;
  includeWithReason?: boolean;
}

export interface ExtractedNotesResult {
  extractedTopics: Array<{ title: string; summary: string; pageRef?: string }>;
  keyFormulas: string[];
  keyDefinitions: string[];
  legibilityWarnings: string[];
}

export interface ByokConfig {
  enabled: boolean;
  provider: 'gemini' | 'openai-compatible';
  apiKey: string;
  model: string;
  openaiBaseUrl?: string;
}

export interface AppSettings {
  id: string;
  defaultPasscode: string;
  compressionPreset: CompressionPreset;
  tvFontScale: number;
  audioMuted: boolean;
  theme: 'dark' | 'light';
  defaultStrictness: GradingStrictness;
  byokConfig: ByokConfig;
}

export interface ApiHealthStatus {
  ok: boolean;
  configured: boolean;
  provider: 'gemini' | 'openai-compatible';
  requiresPasscode: boolean;
  maxImages: number;
  checkedAt: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  text: string;
}
