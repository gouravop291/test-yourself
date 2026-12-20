import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GENERATE_TEST_SYSTEM_PROMPT } from './_lib/prompts';
import {
  MAX_BODY_BYTES,
  callVisionModel,
  estimateBodyBytes,
  getProviderConfig,
  handleApiError,
  parseJsonDefensive,
  setCorsHeaders,
  validateIncomingImages,
  verifyPasscode,
} from './_lib/provider';

interface SectionRequest {
  id: string;
  code: string;
  title: string;
  instructions: string;
  questionType: string;
  count: number;
  marksPerQuestion: number;
  includeAssertionReason?: boolean;
  includeWithReason?: boolean;
}

interface RawQuestion {
  id?: string;
  number?: number;
  sectionId?: string;
  type?: string;
  marks?: number;
  topicTag?: string;
  difficultyTag?: string;
  questionText?: string;
  subParts?: Array<{ label: string; text: string; marks?: number }>;
  options?: string[];
  correctOptionIndex?: number;
  correctAnswer?: string;
  markingPoints?: Array<{ point: string; marks: number }>;
  commonTrapHint?: string;
  sourceRef?: string;
}

interface RawPaper {
  title?: string;
  examSubtitle?: string;
  subject?: string;
  classLevel?: string;
  generalInstructions?: string[];
  sections?: Array<{ id: string; code: string; title: string; instructions: string; questionType: string }>;
  questions?: RawQuestion[];
  sourceNotesSummary?: string;
  legibilityWarnings?: string[];
}

function validateGeneratedPaper(paper: RawPaper, requestedTotalMarks: number): { valid: boolean; issues: string[]; computedMarks: number } {
  const issues: string[] = [];
  if (!Array.isArray(paper.questions) || paper.questions.length === 0) {
    return { valid: false, issues: ['No questions returned.'], computedMarks: 0 };
  }

  let computedMarks = 0;
  for (let i = 0; i < paper.questions.length; i++) {
    const q = paper.questions[i];
    const m = Number(q.marks);
    if (!Number.isFinite(m) || m <= 0) {
      issues.push(`Question ${i + 1} has invalid marks.`);
    } else {
      computedMarks += m;
    }
    if (!q.questionText || typeof q.questionText !== 'string' || !q.questionText.trim()) {
      issues.push(`Question ${i + 1} is missing questionText.`);
    }
    if (q.type === 'MCQ' || q.type === 'ASSERTION_REASON') {
      if (!Array.isArray(q.options) || q.options.length !== 4) {
        issues.push(`Question ${i + 1} (${q.type}) must have exactly 4 options.`);
      }
      if (typeof q.correctOptionIndex !== 'number' || q.correctOptionIndex < 0 || q.correctOptionIndex > 3) {
        issues.push(`Question ${i + 1} (${q.type}) has invalid correctOptionIndex.`);
      }
    }
  }

  const roundedComputed = Math.round(computedMarks * 100) / 100;
  if (Math.abs(roundedComputed - requestedTotalMarks) > 0.01) {
    issues.push(`Total marks mismatch: got ${roundedComputed}, expected ${requestedTotalMarks}.`);
  }

  return { valid: issues.length === 0, issues, computedMarks: roundedComputed };
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  setCorsHeaders(res);
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const config = getProviderConfig();
  if (!verifyPasscode(req, config.passcode)) {
    res.status(401).json({ error: 'Invalid or missing app passcode.' });
    return;
  }

  if (estimateBodyBytes(req.body) > MAX_BODY_BYTES) {
    res.status(413).json({
      error: 'Upload payload exceeds safe 4.2 MB limit. Use Two-Step Notes Mode or Compact compression.',
    });
    return;
  }

  const body = (req.body ?? {}) as {
    images?: unknown;
    extractedNotesText?: string;
    title?: string;
    examSubtitle?: string;
    subject?: string;
    classLevel?: string;
    examDate?: string;
    language?: string;
    requestedTotalMarks?: number;
    durationMinutes?: number;
    difficulty?: string;
    sourceMode?: string;
    negativeMarkingPerWrongMcq?: number;
    customInstructions?: string;
    sections?: SectionRequest[];
  };

  const hasNotesText = typeof body.extractedNotesText === 'string' && body.extractedNotesText.trim().length > 20;
  const imgCheck = validateIncomingImages(body.images, config.maxImages, hasNotesText);
  if (!imgCheck.ok) {
    res.status(400).json({ error: imgCheck.error });
    return;
  }

  if (!hasNotesText && imgCheck.images.length === 0) {
    res.status(400).json({ error: 'Provide either compressed page photos or extracted notes text.' });
    return;
  }

  const requestedTotalMarks = Number(body.requestedTotalMarks);
  const durationMinutes = Number(body.durationMinutes);
  if (!Number.isFinite(requestedTotalMarks) || requestedTotalMarks < 5 || requestedTotalMarks > 100) {
    res.status(400).json({ error: 'Total marks must be between 5 and 100.' });
    return;
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes < 5 || durationMinutes > 240) {
    res.status(400).json({ error: 'Duration must be between 5 and 240 minutes.' });
    return;
  }

  const sectionLines = Array.isArray(body.sections)
    ? body.sections
        .filter((s) => s.count > 0)
        .map(
          (s) =>
            `- Section ${s.code} (id="${s.id}"): "${s.title}", type=${s.questionType}, count=${s.count}, marksPerQuestion=${s.marksPerQuestion} (subtotal=${s.count * s.marksPerQuestion})${s.includeAssertionReason ? ', include 1-2 ASSERTION_REASON items' : ''}${s.includeWithReason ? ', ask for brief reason' : ''}`
        )
        .join('\n')
    : '- Section A: balanced mix summing to requestedTotalMarks';

  const userPrompt = [
    `Generate a complete authentic school/board exam paper with these EXACT settings:`,
    `Paper Title: ${body.title || 'Chapter Practice Paper'}`,
    `Exam Subtitle: ${body.examSubtitle || 'Chapter Practice Examination'}`,
    `Subject: ${body.subject || 'Science'}`,
    `Class / Section: ${body.classLevel || 'Class 9 — B'}`,
    `Language: ${body.language || 'English'}`,
    `Requested Total Marks: ${requestedTotalMarks}`,
    `Duration Minutes: ${durationMinutes}`,
    `Difficulty Mode: ${body.difficulty || 'STANDARD'}`,
    `Source Mode: ${body.sourceMode || 'STRICT_SOURCE'}`,
    `Negative Marking per wrong MCQ: ${body.negativeMarkingPerWrongMcq ?? 0}`,
    `Required Section Blueprint:\n${sectionLines}`,
    body.customInstructions ? `Custom Instructions: ${body.customInstructions}` : '',
    hasNotesText ? `\nEXTRACTED SOURCE NOTES:\n${body.extractedNotesText?.slice(0, 28000)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    let raw = await callVisionModel({
      config,
      systemPrompt: GENERATE_TEST_SYSTEM_PROMPT,
      userPrompt,
      images: imgCheck.images,
      temperature: 0.25,
    });

    let parsed: RawPaper;
    let check: { valid: boolean; issues: string[]; computedMarks: number };

    try {
      parsed = parseJsonDefensive<RawPaper>(raw);
      check = validateGeneratedPaper(parsed, requestedTotalMarks);
    } catch {
      parsed = {};
      check = { valid: false, issues: ['Malformed JSON returned on first pass.'], computedMarks: 0 };
    }

    // 1 automatic repair pass if JSON malformed or mark sums/options invalid
    if (!check.valid) {
      const repairPrompt = `${userPrompt}\n\nREPAIR TASK: Your previous output had these validation errors:\n${check.issues.map((i) => `- ${i}`).join('\n')}\nPrevious draft:\n${raw.slice(0, 18000)}\n\nReturn a strictly valid corrected JSON paper where sum(question.marks) === ${requestedTotalMarks} and every MCQ has exactly 4 distinct options and valid correctOptionIndex (0-3).`;
      raw = await callVisionModel({
        config,
        systemPrompt: GENERATE_TEST_SYSTEM_PROMPT,
        userPrompt: repairPrompt,
        images: [],
        temperature: 0.1,
      });
      parsed = parseJsonDefensive<RawPaper>(raw);
      check = validateGeneratedPaper(parsed, requestedTotalMarks);
    }

    const now = new Date().toISOString();
    const questions = (parsed.questions ?? []).map((q, idx) => ({
      id: q.id || `q-${idx + 1}`,
      number: idx + 1,
      sectionId: q.sectionId || parsed.sections?.[0]?.id || 'sec-a',
      type: q.type || 'SHORT_QA',
      marks: Number(q.marks) || 1,
      topicTag: q.topicTag || body.subject || 'General',
      difficultyTag: q.difficultyTag || (body.difficulty === 'EASY' ? 'EASY' : body.difficulty === 'STANDARD' ? 'STANDARD' : 'HARD'),
      questionText: (q.questionText ?? '').trim(),
      subParts: Array.isArray(q.subParts) ? q.subParts : undefined,
      options: Array.isArray(q.options) && q.options.length === 4 ? q.options : undefined,
      correctOptionIndex:
        typeof q.correctOptionIndex === 'number' && q.correctOptionIndex >= 0 && q.correctOptionIndex <= 3
          ? q.correctOptionIndex
          : undefined,
      correctAnswer: (q.correctAnswer ?? '').trim(),
      markingPoints:
        Array.isArray(q.markingPoints) && q.markingPoints.length > 0
          ? q.markingPoints
          : [{ point: 'Complete accurate answer matching model key', marks: Number(q.marks) || 1 }],
      commonTrapHint: q.commonTrapHint,
      sourceRef: q.sourceRef,
    }));

    const computedTotalMarks = Math.round(questions.reduce((acc, q) => acc + q.marks, 0) * 100) / 100;

    res.status(200).json({
      id: `paper-${Date.now()}`,
      title: parsed.title || body.title || 'Chapter Practice Paper',
      examSubtitle: parsed.examSubtitle || body.examSubtitle || 'Chapter Practice Examination',
      subject: parsed.subject || body.subject || 'Science',
      classLevel: parsed.classLevel || body.classLevel || 'Class 9 — B',
      examDate: body.examDate || now.slice(0, 10),
      language: body.language || 'English',
      difficulty: body.difficulty || 'STANDARD',
      sourceMode: body.sourceMode || 'STRICT_SOURCE',
      requestedTotalMarks,
      computedTotalMarks,
      durationMinutes,
      negativeMarkingPerWrongMcq: Number(body.negativeMarkingPerWrongMcq ?? 0),
      generalInstructions:
        Array.isArray(parsed.generalInstructions) && parsed.generalInstructions.length > 0
          ? parsed.generalInstructions
          : [
              'All questions are compulsory unless otherwise stated.',
              'Write neat, well-structured answers with proper units and steps.',
              'Marks allotted to each question are indicated in square brackets on the right.',
            ],
      sections:
        Array.isArray(parsed.sections) && parsed.sections.length > 0
          ? parsed.sections
          : [{ id: 'sec-a', code: 'A', title: 'Questions', instructions: 'Attempt all questions.', questionType: 'MIXED' }],
      questions,
      sourceNotesSummary: parsed.sourceNotesSummary,
      legibilityWarnings: Array.isArray(parsed.legibilityWarnings) ? parsed.legibilityWarnings : [],
      validationIssues: check.valid ? [] : check.issues,
      createdAt: now,
      updatedAt: now,
      schemaVersion: 1,
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
