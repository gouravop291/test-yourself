import type { VercelRequest, VercelResponse } from '@vercel/node';
import { EXTRACT_NOTES_SYSTEM_PROMPT } from './_lib/prompts';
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
      error: 'Upload payload is too large. Compress photos more aggressively or send smaller batches.',
    });
    return;
  }

  const body = (req.body ?? {}) as { images?: unknown; subject?: string };
  const imgCheck = validateIncomingImages(body.images, config.maxImages, false);
  if (!imgCheck.ok) {
    res.status(400).json({ error: imgCheck.error });
    return;
  }

  try {
    const subjectHint = typeof body.subject === 'string' && body.subject.trim()
      ? `Subject hint: ${body.subject.trim()}.`
      : 'Subject not specified; infer from photos.';

    const raw = await callVisionModel({
      config,
      systemPrompt: EXTRACT_NOTES_SYSTEM_PROMPT,
      userPrompt: `Extract clean study notes, formulas, definitions, and any legibility warnings from these ${imgCheck.images.length} page photo(s). ${subjectHint}`,
      images: imgCheck.images,
      temperature: 0.1,
    });

    const parsed = parseJsonDefensive<{
      extractedTopics?: Array<{ title: string; summary: string; pageRef?: string }>;
      keyFormulas?: string[];
      keyDefinitions?: string[];
      legibilityWarnings?: string[];
    }>(raw);

    res.status(200).json({
      extractedTopics: Array.isArray(parsed.extractedTopics) ? parsed.extractedTopics : [],
      keyFormulas: Array.isArray(parsed.keyFormulas) ? parsed.keyFormulas : [],
      keyDefinitions: Array.isArray(parsed.keyDefinitions) ? parsed.keyDefinitions : [],
      legibilityWarnings: Array.isArray(parsed.legibilityWarnings) ? parsed.legibilityWarnings : [],
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
