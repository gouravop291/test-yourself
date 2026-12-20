import type { VercelRequest, VercelResponse } from '@vercel/node';
import { STRICT_GRADE_SYSTEM_PROMPT } from './_lib/prompts';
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

type StrictnessLevel = 'LENIENT' | 'FAIR_TEACHER' | 'STRICT_BOARD';

function computeGradeAndBand(pct: number): { grade: string; band: string } {
  if (pct >= 90) return { grade: 'A+', band: 'Distinction' };
  if (pct >= 80) return { grade: 'A', band: 'Distinction' };
  if (pct >= 70) return { grade: 'B+', band: 'Strong' };
  if (pct >= 60) return { grade: 'B', band: 'Strong' };
  if (pct >= 50) return { grade: 'C', band: 'Passing' };
  if (pct >= 35) return { grade: 'D', band: 'Passing' };
  return { grade: 'E', band: 'Needs Work' };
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
      error: 'Answer-sheet payload exceeds safe 4.2 MB limit. Try Compact compression or fewer photos.',
    });
    return;
  }

  const body = (req.body ?? {}) as {
    images?: unknown;
    strictness?: StrictnessLevel;
    paperId?: string;
    paperTitle?: string;
    questions?: Array<{
      id: string;
      number: number;
      type: string;
      marks: number;
      topicTag: string;
      questionText: string;
      correctAnswer: string;
      markingPoints: Array<{ point: string; marks: number }>;
    }>;
  };

  const imgCheck = validateIncomingImages(body.images, config.maxImages, false);
  if (!imgCheck.ok) {
    res.status(400).json({ error: imgCheck.error });
    return;
  }

  if (!Array.isArray(body.questions) || body.questions.length === 0) {
    res.status(400).json({ error: 'Paper questions with marking points are required for grading.' });
    return;
  }

  const strictness: StrictnessLevel =
    body.strictness === 'LENIENT' || body.strictness === 'FAIR_TEACHER'
      ? body.strictness
      : 'STRICT_BOARD';

  const totalMax = Math.round(body.questions.reduce((s, q) => s + Number(q.marks || 0), 0) * 100) / 100;

  const rubricJson = JSON.stringify(body.questions, null, 2);
  const userPrompt = [
    `Grade the attached ${imgCheck.images.length} handwritten student answer-sheet photo(s).`,
    `Paper Title: ${body.paperTitle || 'Exam Paper'}`,
    `Strictness Mode: ${strictness} (apply this grading strictness rigorously)`,
    `Total Maximum Marks: ${totalMax}`,
    `LOCKED QUESTION PAPER & MARKING RUBRIC:\n${rubricJson}`,
  ].join('\n\n');

  try {
    const raw = await callVisionModel({
      config,
      systemPrompt: STRICT_GRADE_SYSTEM_PROMPT,
      userPrompt,
      images: imgCheck.images,
      temperature: 0.1,
    });

    const parsed = parseJsonDefensive<{
      overallSummary?: string;
      strengths?: string[];
      weakTopics?: string[];
      nextRevisionActions?: string[];
      evaluations?: Array<{
        questionId: string;
        questionNumber: number;
        topicTag: string;
        maxMarks: number;
        awardedMarks: number;
        status: string;
        confidence: string;
        transcribedSnippet?: string;
        earnedPoints?: string[];
        missedPoints?: string[];
        teacherRemark?: string;
      }>;
    }>(raw);

    const evalMap = new Map(
      (parsed.evaluations ?? []).map((e) => [e.questionId, e])
    );

    const evaluations = body.questions.map((q) => {
      const ev = evalMap.get(q.id);
      const maxMarks = Number(q.marks) || 0;
      const clamped = ev
        ? Math.max(0, Math.min(maxMarks, Math.round(Number(ev.awardedMarks || 0) * 4) / 4))
        : 0;
      return {
        questionId: q.id,
        questionNumber: q.number,
        topicTag: q.topicTag,
        maxMarks,
        awardedMarks: clamped,
        status: ev?.status || 'UNATTEMPTED',
        confidence: ev?.confidence || (ev ? 'MEDIUM' : 'LOW'),
        transcribedSnippet: ev?.transcribedSnippet ?? '',
        earnedPoints: Array.isArray(ev?.earnedPoints) ? ev.earnedPoints : [],
        missedPoints: Array.isArray(ev?.missedPoints)
          ? ev.missedPoints
          : ['No visible answer found in uploaded photos.'],
        teacherRemark: ev?.teacherRemark ?? 'Not attempted in submitted photos.',
        manuallyOverridden: false,
      };
    });

    const totalAwarded = Math.round(evaluations.reduce((s, e) => s + e.awardedMarks, 0) * 100) / 100;
    const percentage = totalMax > 0 ? Math.round((totalAwarded / totalMax) * 1000) / 10 : 0;
    const { grade, band } = computeGradeAndBand(percentage);

    res.status(200).json({
      id: `report-${Date.now()}`,
      paperId: body.paperId || 'unknown',
      paperTitle: body.paperTitle || 'Exam Paper',
      gradedAt: new Date().toISOString(),
      strictness,
      totalAwarded,
      totalMax,
      percentage,
      grade,
      band,
      overallSummary: parsed.overallSummary || `Graded strictly under ${strictness} mode.`,
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
      weakTopics: Array.isArray(parsed.weakTopics) ? parsed.weakTopics : [],
      nextRevisionActions: Array.isArray(parsed.nextRevisionActions) ? parsed.nextRevisionActions : [],
      evaluations,
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
