import type {
  ApiHealthStatus,
  ByokConfig,
  CompressedPhoto,
  DifficultyMode,
  ExtractedNotesResult,
  GradedReport,
  GradingStrictness,
  Question,
  SectionMixerItem,
  SourceMode,
  TestPaper,
} from '../types';
import { computeGradeAndBand } from '../utils/validateTest';

const GEMINI_FALLBACK_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-2.5-flash-lite',
];

export async function checkApiHealth(): Promise<ApiHealthStatus> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Partial<ApiHealthStatus>;
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      provider: data.provider === 'openai-compatible' ? 'openai-compatible' : 'gemini',
      requiresPasscode: Boolean(data.requiresPasscode),
      maxImages: Number(data.maxImages) || 8,
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return {
      ok: false,
      configured: false,
      provider: 'gemini',
      requiresPasscode: false,
      maxImages: 8,
      checkedAt: new Date().toISOString(),
    };
  }
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown; message?: string };
    if (typeof data?.error === 'string' && data.error.trim()) return data.error;
    if (data?.error && typeof data.error === 'object') {
      const nested = data.error as { message?: string; status?: string };
      if (typeof nested.message === 'string' && nested.message.trim()) {
        return nested.message;
      }
      if (typeof nested.status === 'string' && nested.status.trim()) {
        return nested.status;
      }
    }
    if (typeof data?.message === 'string' && data.message.trim()) return data.message;
  } catch {
    // ignore JSON parse errors
  }
  if (res.status === 413) return 'Upload too large (HTTP 413). Use Compact preset or Two-Step Notes Mode.';
  if (res.status === 401 || res.status === 403) return 'Invalid or unauthorized API key (HTTP 401/403).';
  if (res.status === 429) return 'AI quota or rate limit reached (HTTP 429). Wait a minute and retry.';
  if (res.status === 504) return 'Request timed out (HTTP 504). Try fewer pages or Two-Step Notes Mode.';
  return `Server error (HTTP ${res.status}).`;
}

async function callByokVision(args: {
  byok: ByokConfig;
  systemPrompt: string;
  userPrompt: string;
  images?: Array<{ dataUrl: string; mimeType: string }>;
}): Promise<string> {
  const { byok, systemPrompt, userPrompt, images = [] } = args;
  const apiKey = byok.apiKey.trim();
  if (!apiKey) {
    throw new Error('BYOK API key is empty. Paste and save your Gemini key in Settings.');
  }

  if (byok.provider === 'gemini') {
    const parts: Array<Record<string, unknown>> = [{ text: userPrompt }];
    for (const img of images) {
      const idx = img.dataUrl.indexOf(',');
      parts.push({
        inline_data: {
          mime_type: img.mimeType,
          data: idx >= 0 ? img.dataUrl.slice(idx + 1) : img.dataUrl,
        },
      });
    }

    const models = Array.from(
      new Set([byok.model?.trim() || 'gemini-4-hydrogen', ...GEMINI_FALLBACK_MODELS])
    );

    let lastError = 'All Gemini models failed.';
    for (const modelId of models) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        });

        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
          if (text.trim()) return text;
          lastError = `Gemini (${modelId}) returned empty text.`;
          continue;
        }

        const msg = await parseErrorMessage(res);
        if (res.status === 401 || res.status === 403) {
          throw new Error(`Invalid Gemini API key: ${msg}`);
        }
        lastError = `Gemini (${modelId}): ${msg}`;
        continue;
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('Invalid Gemini API key')) {
          throw err;
        }
        lastError = err instanceof Error ? err.message : 'Network error calling Gemini.';
        continue;
      }
    }
    throw new Error(lastError);
  }

  const content: Array<Record<string, unknown>> = [{ type: 'text', text: userPrompt }];
  for (const img of images) {
    content.push({ type: 'image_url', image_url: { url: img.dataUrl } });
  }
  const baseUrl = (byok.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: byok.model || 'gpt-4o-mini',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content },
      ],
    }),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res));
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return json.choices?.[0]?.message?.content ?? '';
}

function safeParseJson<T>(raw: string): T {
  let clean = raw.trim();
  if (clean.startsWith('```')) {
    clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  try {
    return JSON.parse(clean) as T;
  } catch {
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(clean.slice(start, end + 1)) as T;
    }
    throw new Error('Could not parse JSON returned by vision model.');
  }
}

export async function extractNotesFromPhotos(args: {
  photos: CompressedPhoto[];
  subject: string;
  passcode: string;
  useByok: boolean;
  byok: ByokConfig;
}): Promise<ExtractedNotesResult> {
  const images = args.photos.map((p) => ({ dataUrl: p.dataUrl, mimeType: p.mimeType }));

  if (!args.useByok) {
    const res = await fetch('/api/extract-notes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(args.passcode ? { 'x-app-passcode': args.passcode } : {}),
      },
      body: JSON.stringify({ images, subject: args.subject }),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return (await res.json()) as ExtractedNotesResult;
  }

  const raw = await callByokVision({
    byok: args.byok,
    systemPrompt:
      'Extract clean study notes as strict JSON only: { "extractedTopics": [{"title":"", "summary":"", "pageRef":""}], "keyFormulas": [], "keyDefinitions": [], "legibilityWarnings": [] }',
    userPrompt: `Extract notes for subject "${args.subject}" from these ${images.length} photo(s).`,
    images,
  });
  return safeParseJson<ExtractedNotesResult>(raw);
}

export async function generateTestPaper(args: {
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
  negativeMarkingPerWrongMcq: number;
  customInstructions: string;
  sections: SectionMixerItem[];
  passcode: string;
  useByok: boolean;
  byok: ByokConfig;
}): Promise<TestPaper> {
  const images = args.photos.map((p) => ({ dataUrl: p.dataUrl, mimeType: p.mimeType }));
  const payload = {
    images: args.extractedNotesText ? [] : images,
    extractedNotesText: args.extractedNotesText,
    title: args.title,
    examSubtitle: args.examSubtitle,
    subject: args.subject,
    classLevel: args.classLevel,
    examDate: args.examDate,
    language: args.language,
    requestedTotalMarks: args.requestedTotalMarks,
    durationMinutes: args.durationMinutes,
    difficulty: args.difficulty,
    sourceMode: args.sourceMode,
    negativeMarkingPerWrongMcq: args.negativeMarkingPerWrongMcq,
    customInstructions: args.customInstructions,
    sections: args.sections.filter((s) => s.enabled && s.count > 0),
  };

  if (!args.useByok) {
    const res = await fetch('/api/generate-test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(args.passcode ? { 'x-app-passcode': args.passcode } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return (await res.json()) as TestPaper;
  }

  const promptWithoutImages = { ...payload, images: undefined };
  const raw = await callByokVision({
    byok: args.byok,
    systemPrompt: `You are a senior school/board exam paper setter for TEST YOURSELF.
Return STRICT JSON ONLY (no markdown fences) matching this exact schema:
{
  "title": "string",
  "examSubtitle": "string",
  "subject": "string",
  "classLevel": "string",
  "generalInstructions": ["string"],
  "sections": [{ "id": "sec-a", "code": "A", "title": "string", "instructions": "string", "questionType": "MCQ" }],
  "questions": [{
    "id": "q-1",
    "number": 1,
    "sectionId": "sec-a",
    "type": "MCQ|ASSERTION_REASON|ONE_WORD|FILL_BLANK|TRUE_FALSE|SHORT_QA|LONG_QA|NUMERICAL|CASE_STUDY",
    "marks": 1,
    "topicTag": "string",
    "difficultyTag": "EASY|STANDARD|HARD",
    "questionText": "string",
    "options": ["A","B","C","D"],
    "correctOptionIndex": 0,
    "correctAnswer": "string",
    "markingPoints": [{ "point": "string", "marks": 1 }]
  }]
}
Ensure sum(question.marks) === ${args.requestedTotalMarks} exactly and every MCQ has 4 distinct options.`,
    userPrompt: JSON.stringify(promptWithoutImages),
    images: payload.images,
  });

  const parsed = safeParseJson<Partial<TestPaper>>(raw);
  const now = new Date().toISOString();
  const questions = (parsed.questions ?? []).map((q, idx) => ({
    ...q,
    id: q.id || `q-${idx + 1}`,
    number: idx + 1,
    marks: Number(q.marks) || 1,
    markingPoints:
      Array.isArray(q.markingPoints) && q.markingPoints.length > 0
        ? q.markingPoints
        : [{ point: 'Complete accurate answer', marks: Number(q.marks) || 1 }],
  }));

  return {
    id: `paper-${Date.now()}`,
    title: parsed.title || args.title,
    examSubtitle: parsed.examSubtitle || args.examSubtitle,
    subject: parsed.subject || args.subject,
    classLevel: parsed.classLevel || args.classLevel,
    examDate: args.examDate,
    language: args.language,
    difficulty: args.difficulty,
    sourceMode: args.sourceMode,
    requestedTotalMarks: args.requestedTotalMarks,
    computedTotalMarks: Math.round(questions.reduce((s, q) => s + q.marks, 0) * 100) / 100,
    durationMinutes: args.durationMinutes,
    negativeMarkingPerWrongMcq: args.negativeMarkingPerWrongMcq,
    generalInstructions: parsed.generalInstructions ?? ['All questions are compulsory.'],
    sections: parsed.sections ?? [{ id: 'sec-a', code: 'A', title: 'Questions', instructions: 'Attempt all.', questionType: 'MIXED' }],
    questions,
    sourceNotesSummary: parsed.sourceNotesSummary,
    legibilityWarnings: parsed.legibilityWarnings,
    createdAt: now,
    updatedAt: now,
    schemaVersion: 1,
  };
}

export async function regenerateSingleQuestion(args: {
  paper: TestPaper;
  question: Question;
  reason?: string;
  passcode: string;
  useByok: boolean;
  byok: ByokConfig;
}): Promise<Question> {
  const payload = {
    subject: args.paper.subject,
    classLevel: args.paper.classLevel,
    difficulty: args.paper.difficulty,
    language: args.paper.language,
    sectionId: args.question.sectionId,
    type: args.question.type,
    marks: args.question.marks,
    number: args.question.number,
    topicTag: args.question.topicTag,
    existingStems: args.paper.questions.map((q) => q.questionText),
    sourceNotesSummary: args.paper.sourceNotesSummary,
    reason: args.reason,
  };

  if (!args.useByok) {
    const res = await fetch('/api/regenerate-question', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(args.passcode ? { 'x-app-passcode': args.passcode } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return (await res.json()) as Question;
  }

  const raw = await callByokVision({
    byok: args.byok,
    systemPrompt: 'Replace one exam question keeping exact sectionId, type, marks. Return strict JSON for one Question object.',
    userPrompt: JSON.stringify(payload),
  });
  return safeParseJson<Question>(raw);
}

export async function gradeAnswerSheets(args: {
  paper: TestPaper;
  photos: CompressedPhoto[];
  strictness: GradingStrictness;
  passcode: string;
  useByok: boolean;
  byok: ByokConfig;
}): Promise<GradedReport> {
  const images = args.photos.map((p) => ({ dataUrl: p.dataUrl, mimeType: p.mimeType }));
  const payload = {
    images,
    strictness: args.strictness,
    paperId: args.paper.id,
    paperTitle: args.paper.title,
    questions: args.paper.questions.map((q) => ({
      id: q.id,
      number: q.number,
      type: q.type,
      marks: q.marks,
      topicTag: q.topicTag,
      questionText: q.questionText,
      correctAnswer: q.correctAnswer,
      markingPoints: q.markingPoints,
    })),
  };

  if (!args.useByok) {
    const res = await fetch('/api/grade-sheet', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(args.passcode ? { 'x-app-passcode': args.passcode } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return (await res.json()) as GradedReport;
  }

  const raw = await callByokVision({
    byok: args.byok,
    systemPrompt: `You are a strict board examiner grading handwritten answer photos. Strictness=${args.strictness}. Deduct for missing keywords, wrong/missing units, skipped steps. Return strict JSON GradedReport.`,
    userPrompt: JSON.stringify(payload.questions),
    images,
  });
  const parsed = safeParseJson<Partial<GradedReport>>(raw);
  const totalMax = args.paper.questions.reduce((s, q) => s + q.marks, 0);
  const totalAwarded = (parsed.evaluations ?? []).reduce((s, e) => s + Number(e.awardedMarks || 0), 0);
  const pct = totalMax > 0 ? Math.round((totalAwarded / totalMax) * 1000) / 10 : 0;
  const { grade, band } = computeGradeAndBand(pct);

  return {
    id: `report-${Date.now()}`,
    paperId: args.paper.id,
    paperTitle: args.paper.title,
    gradedAt: new Date().toISOString(),
    strictness: args.strictness,
    totalAwarded: Math.round(totalAwarded * 100) / 100,
    totalMax,
    percentage: pct,
    grade,
    band,
    overallSummary: parsed.overallSummary || `Graded under ${args.strictness} mode.`,
    strengths: parsed.strengths ?? [],
    weakTopics: parsed.weakTopics ?? [],
    nextRevisionActions: parsed.nextRevisionActions ?? [],
    evaluations: parsed.evaluations ?? [],
  };
}
