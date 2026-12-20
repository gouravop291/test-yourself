import type { VercelRequest, VercelResponse } from '@vercel/node';
import { REGENERATE_QUESTION_SYSTEM_PROMPT } from './_lib/prompts';
import {
  callVisionModel,
  getProviderConfig,
  handleApiError,
  parseJsonDefensive,
  setCorsHeaders,
  verifyPasscode,
} from './_lib/provider';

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

  const body = (req.body ?? {}) as {
    subject?: string;
    classLevel?: string;
    difficulty?: string;
    language?: string;
    sectionId?: string;
    type?: string;
    marks?: number;
    number?: number;
    topicTag?: string;
    existingStems?: string[];
    sourceNotesSummary?: string;
    reason?: string;
  };

  if (!body.sectionId || !body.type || !Number.isFinite(Number(body.marks))) {
    res.status(400).json({ error: 'Missing required fields: sectionId, type, marks.' });
    return;
  }

  const userPrompt = [
    `Generate ONE replacement question matching EXACTLY:`,
    `Subject: ${body.subject || 'Science'}`,
    `Class Level: ${body.classLevel || 'Class 9 — B'}`,
    `Difficulty: ${body.difficulty || 'STANDARD'}`,
    `Language: ${body.language || 'English'}`,
    `sectionId: ${body.sectionId}`,
    `number: ${body.number ?? 1}`,
    `type: ${body.type}`,
    `marks: ${Number(body.marks)}`,
    body.topicTag ? `Preferred topic: ${body.topicTag}` : '',
    body.reason ? `Why replacing: ${body.reason}` : '',
    body.sourceNotesSummary ? `Chapter context: ${body.sourceNotesSummary}` : '',
    Array.isArray(body.existingStems) && body.existingStems.length > 0
      ? `Avoid duplicating these existing stems:\n${body.existingStems.map((s) => `- ${s}`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const raw = await callVisionModel({
      config,
      systemPrompt: REGENERATE_QUESTION_SYSTEM_PROMPT,
      userPrompt,
      temperature: 0.45,
    });
    const parsed = parseJsonDefensive<Record<string, unknown>>(raw);
    res.status(200).json({
      ...parsed,
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : `q-regen-${Date.now()}`,
      number: Number(body.number ?? 1),
      sectionId: body.sectionId,
      type: body.type,
      marks: Number(body.marks),
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
