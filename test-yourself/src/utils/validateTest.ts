import type { SectionMixerItem, TestPaper } from '../types';

export interface ValidationResult {
  valid: boolean;
  computedTotalMarks: number;
  mismatchDelta: number;
  issues: string[];
  warnings: string[];
}

export function computeGradeAndBand(percentage: number): { grade: string; band: string } {
  const pct = Number.isFinite(percentage) ? percentage : 0;
  if (pct >= 90) return { grade: 'A+', band: 'Distinction' };
  if (pct >= 80) return { grade: 'A', band: 'Distinction' };
  if (pct >= 70) return { grade: 'B+', band: 'Strong' };
  if (pct >= 60) return { grade: 'B', band: 'Strong' };
  if (pct >= 50) return { grade: 'C', band: 'Passing' };
  if (pct >= 35) return { grade: 'D', band: 'Passing' };
  return { grade: 'E', band: 'Needs Work' };
}

export function suggestDurationMinutes(totalMarks: number): number {
  const raw = Math.max(10, Math.round((totalMarks * 1.8) / 5) * 5);
  return Math.min(240, raw);
}

export function validateTestPaper(paper: TestPaper): ValidationResult {
  const issues: string[] = [];
  const warnings: string[] = [];
  const seenIds = new Set<string>();
  let computedTotalMarks = 0;

  paper.questions.forEach((q, idx) => {
    if (seenIds.has(q.id)) {
      issues.push(`Duplicate question ID "${q.id}" at position ${idx + 1}.`);
    }
    seenIds.add(q.id);

    if (q.number !== idx + 1) {
      warnings.push(`Question at index ${idx + 1} is numbered Q${q.number}.`);
    }

    const qMarks = Number(q.marks) || 0;
    if (qMarks <= 0) {
      issues.push(`Q${idx + 1} has non-positive marks.`);
    }
    computedTotalMarks += qMarks;

    if (q.type === 'MCQ' || q.type === 'ASSERTION_REASON') {
      if (!q.options || q.options.length !== 4) {
        issues.push(`Q${idx + 1} (${q.type}) must have exactly 4 options.`);
      } else {
        const distinct = new Set(q.options.map((o) => o.trim().toLowerCase()));
        if (distinct.size < 4) {
          issues.push(`Q${idx + 1} has duplicate or empty MCQ options.`);
        }
      }
      if (q.correctOptionIndex === undefined || q.correctOptionIndex < 0 || q.correctOptionIndex > 3) {
        issues.push(`Q${idx + 1} is missing a valid correctOptionIndex (0–3).`);
      }
    }

    const mpSum = Math.round(q.markingPoints.reduce((s, p) => s + (Number(p.marks) || 0), 0) * 100) / 100;
    if (Math.abs(mpSum - qMarks) > 0.01) {
      warnings.push(`Q${idx + 1} marking points sum to ${mpSum}, expected ${qMarks}.`);
    }
  });

  computedTotalMarks = Math.round(computedTotalMarks * 100) / 100;
  const mismatchDelta = Math.round((computedTotalMarks - paper.requestedTotalMarks) * 100) / 100;
  if (Math.abs(mismatchDelta) > 0.01) {
    issues.push(
      `Total marks mismatch: paper sums to ${computedTotalMarks} marks, requested ${paper.requestedTotalMarks} (${mismatchDelta > 0 ? '+' : ''}${mismatchDelta}).`
    );
  }

  return {
    valid: issues.length === 0,
    computedTotalMarks,
    mismatchDelta,
    issues,
    warnings,
  };
}

export function normalizeMarkingPoints(paper: TestPaper): TestPaper {
  return {
    ...paper,
    questions: paper.questions.map((q) => {
      const target = Number(q.marks) || 1;
      if (!q.markingPoints.length) {
        return { ...q, markingPoints: [{ point: 'Accurate complete answer', marks: target }] };
      }
      const sum = q.markingPoints.reduce((s, p) => s + (Number(p.marks) || 0), 0);
      if (sum <= 0 || Math.abs(sum - target) <= 0.01) return q;
      const ratio = target / sum;
      const adjusted = q.markingPoints.map((p, idx) => {
        if (idx === q.markingPoints.length - 1) return p;
        return { ...p, marks: Math.max(0.25, Math.round(p.marks * ratio * 4) / 4) };
      });
      const prevSum = adjusted.slice(0, -1).reduce((s, p) => s + p.marks, 0);
      adjusted[adjusted.length - 1] = {
        ...adjusted[adjusted.length - 1],
        marks: Math.max(0.25, Math.round((target - prevSum) * 100) / 100),
      };
      return { ...q, markingPoints: adjusted };
    }),
  };
}

export function createDefaultMixer(): SectionMixerItem[] {
  return [
    {
      id: 'sec-a',
      enabled: true,
      code: 'A',
      title: 'Multiple Choice Questions',
      instructions: 'Choose the single best option (A, B, C, or D).',
      questionType: 'MCQ',
      count: 5,
      marksPerQuestion: 1,
      includeAssertionReason: false,
    },
    {
      id: 'sec-b',
      enabled: true,
      code: 'B',
      title: 'Very Short Answer / Objective',
      instructions: 'Answer in one word, one line, or brief sentence.',
      questionType: 'ONE_WORD',
      count: 3,
      marksPerQuestion: 1,
      includeWithReason: false,
    },
    {
      id: 'sec-c',
      enabled: true,
      code: 'C',
      title: 'Short Answer Questions',
      instructions: 'Answer concisely with required keywords.',
      questionType: 'SHORT_QA',
      count: 2,
      marksPerQuestion: 2,
    },
    {
      id: 'sec-d',
      enabled: true,
      code: 'D',
      title: 'Long Answer Questions',
      instructions: 'Explain in detail with clear points or diagrams.',
      questionType: 'LONG_QA',
      count: 1,
      marksPerQuestion: 5,
    },
    {
      id: 'sec-e',
      enabled: true,
      code: 'E',
      title: 'Case Study / Numericals',
      instructions: 'Show complete formula, substitution, and units.',
      questionType: 'NUMERICAL',
      count: 1,
      marksPerQuestion: 3,
    },
  ];
}

export const MIXER_PRESETS: Array<{
  id: string;
  label: string;
  totalMarks: number;
  duration: number;
  counts: Record<string, { enabled: boolean; count: number; marks: number }>;
}> = [
  {
    id: '20-mixed',
    label: '20-Mark Mixed',
    totalMarks: 20,
    duration: 40,
    counts: {
      'sec-a': { enabled: true, count: 5, marks: 1 },
      'sec-b': { enabled: true, count: 3, marks: 1 },
      'sec-c': { enabled: true, count: 2, marks: 2 },
      'sec-d': { enabled: true, count: 1, marks: 5 },
      'sec-e': { enabled: true, count: 1, marks: 3 },
    },
  },
  {
    id: '20-written',
    label: '20-Mark No-MCQ Written',
    totalMarks: 20,
    duration: 40,
    counts: {
      'sec-a': { enabled: false, count: 0, marks: 1 },
      'sec-b': { enabled: true, count: 3, marks: 1 },
      'sec-c': { enabled: true, count: 3, marks: 2 },
      'sec-d': { enabled: true, count: 1, marks: 5 },
      'sec-e': { enabled: true, count: 2, marks: 3 },
    },
  },
  {
    id: '30-unit',
    label: '30-Mark Unit Test',
    totalMarks: 30,
    duration: 55,
    counts: {
      'sec-a': { enabled: true, count: 6, marks: 1 },
      'sec-b': { enabled: true, count: 4, marks: 1 },
      'sec-c': { enabled: true, count: 3, marks: 2 },
      'sec-d': { enabled: true, count: 2, marks: 4 },
      'sec-e': { enabled: true, count: 2, marks: 3 },
    },
  },
  {
    id: '50-full',
    label: '50-Mark Full Chapter',
    totalMarks: 50,
    duration: 90,
    counts: {
      'sec-a': { enabled: true, count: 10, marks: 1 },
      'sec-b': { enabled: true, count: 5, marks: 1 },
      'sec-c': { enabled: true, count: 5, marks: 2 },
      'sec-d': { enabled: true, count: 3, marks: 5 },
      'sec-e': { enabled: true, count: 2, marks: 5 },
    },
  },
  {
    id: 'mcq-drill',
    label: 'MCQ Speed Drill',
    totalMarks: 15,
    duration: 15,
    counts: {
      'sec-a': { enabled: true, count: 15, marks: 1 },
      'sec-b': { enabled: false, count: 0, marks: 1 },
      'sec-c': { enabled: false, count: 0, marks: 2 },
      'sec-d': { enabled: false, count: 0, marks: 5 },
      'sec-e': { enabled: false, count: 0, marks: 3 },
    },
  },
];

export function autoBalanceMixer(
  mixer: SectionMixerItem[],
  targetMarks: number
): SectionMixerItem[] {
  const next = mixer.map((s) => ({ ...s }));
  const active = next.filter((s) => s.enabled && s.marksPerQuestion > 0);
  if (active.length === 0) return next;

  let currentTotal = active.reduce((sum, s) => sum + s.count * s.marksPerQuestion, 0);
  let safety = 0;

  while (currentTotal !== targetMarks && safety < 200) {
    safety++;
    if (currentTotal < targetMarks) {
      const diff = targetMarks - currentTotal;
      const fit =
        active.find((s) => s.marksPerQuestion === diff) ||
        active.find((s) => s.marksPerQuestion <= diff) ||
        active[0];
      fit.count += 1;
    } else {
      const excess = currentTotal - targetMarks;
      const candidates = active.filter((s) => s.count > 0);
      if (candidates.length === 0) break;
      const fit =
        candidates.find((s) => s.marksPerQuestion === excess) ||
        candidates.sort((a, b) => a.marksPerQuestion - b.marksPerQuestion)[0];
      fit.count -= 1;
    }
    currentTotal = active.reduce((sum, s) => sum + s.count * s.marksPerQuestion, 0);
  }

  return next;
}
