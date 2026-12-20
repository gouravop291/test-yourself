import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';

export type VisionProviderType = 'gemini' | 'openai-compatible';

export interface ProviderConfig {
  provider: VisionProviderType;
  apiKey: string;
  model: string;
  maxImages: number;
  passcode?: string;
}

export interface IncomingImage {
  dataUrl: string;
  mimeType: string;
}

export const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/webp', 'image/png']);
export const MAX_BODY_BYTES = 4_200_000; // ~4.2 MB safe ceiling under 4.5 MB Vercel limit

export function getProviderConfig(): ProviderConfig {
  const rawProvider = (process.env.VISION_PROVIDER ?? 'gemini').trim().toLowerCase();
  const provider: VisionProviderType =
    rawProvider === 'openai-compatible' ? 'openai-compatible' : 'gemini';
  const apiKey = (process.env.VISION_API_KEY ?? '').trim();
  const model = (
    process.env.VISION_MODEL ??
    (provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini')
  ).trim();
  const maxImagesParsed = Number.parseInt(process.env.MAX_IMAGES_PER_REQUEST ?? '8', 10);
  const maxImages = Number.isFinite(maxImagesParsed) && maxImagesParsed > 0 ? maxImagesParsed : 8;
  const passcode = process.env.APP_PASSCODE?.trim() || undefined;

  return { provider, apiKey, model, maxImages, passcode };
}

export function setCorsHeaders(res: VercelResponse): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

/**
 * Constant-time passcode check that safely compares byte lengths first
 * so crypto.timingSafeEqual never throws a RangeError on mismatched lengths.
 */
export function verifyPasscode(req: VercelRequest, expectedPasscode?: string): boolean {
  if (!expectedPasscode) return true;
  const rawHeader = req.headers['x-app-passcode'];
  const provided = Array.isArray(rawHeader) ? rawHeader[0] ?? '' : rawHeader ?? '';
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expectedPasscode, 'utf8');
  if (a.byteLength !== b.byteLength) return false;
  return crypto.timingSafeEqual(a, b);
}

export function estimateBodyBytes(body: unknown): number {
  try {
    return Buffer.byteLength(typeof body === 'string' ? body : JSON.stringify(body ?? {}), 'utf8');
  } catch {
    return 0;
  }
}

export function validateIncomingImages(
  images: unknown,
  maxImages: number,
  allowEmpty: boolean
): { ok: true; images: IncomingImage[] } | { ok: false; error: string } {
  if (!Array.isArray(images)) {
    if (allowEmpty && images === undefined) return { ok: true, images: [] };
    return { ok: false, error: 'Images must be provided as an array.' };
  }
  if (!allowEmpty && images.length === 0) {
    return { ok: false, error: 'Please upload at least one image.' };
  }
  if (images.length > maxImages) {
    return {
      ok: false,
      error: `Too many images (${images.length}). Maximum allowed per request is ${maxImages}. Use Two-Step Notes Mode for larger chapters.`,
    };
  }

  const parsed: IncomingImage[] = [];
  for (let i = 0; i < images.length; i++) {
    const item = images[i] as Record<string, unknown> | null;
    if (!item || typeof item.dataUrl !== 'string' || !item.dataUrl.startsWith('data:')) {
      return { ok: false, error: `Image ${i + 1} is invalid or missing a base64 data URL.` };
    }
    const commaIdx = item.dataUrl.indexOf(',');
    if (commaIdx === -1) {
      return { ok: false, error: `Image ${i + 1} has a malformed data URL.` };
    }
    const metaMatch = /^data:([^;]+);base64$/i.exec(item.dataUrl.slice(0, commaIdx));
    const mimeType = (
      typeof item.mimeType === 'string' ? item.mimeType : metaMatch?.[1] ?? ''
    ).toLowerCase();

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return {
        ok: false,
        error: `Image ${i + 1} has unsupported MIME type "${mimeType || 'unknown'}". Allowed: JPEG, WebP, PNG.`,
      };
    }
    parsed.push({ dataUrl: item.dataUrl, mimeType });
  }
  return { ok: true, images: parsed };
}

function extractBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

/**
 * Strips accidental markdown code fences and extracts the outermost JSON object.
 */
export function parseJsonDefensive<T>(rawText: string): T {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const slice = cleaned.slice(firstBrace, lastBrace + 1);
      return JSON.parse(slice) as T;
    }
    throw new Error('Upstream model did not return valid JSON.');
  }
}

export class UpstreamApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function callVisionModel(args: {
  config: ProviderConfig;
  systemPrompt: string;
  userPrompt: string;
  images?: IncomingImage[];
  temperature?: number;
  timeoutMs?: number;
}): Promise<string> {
  const { config, systemPrompt, userPrompt, images = [], temperature = 0.25, timeoutMs = 52000 } = args;

  if (!config.apiKey) {
    throw new UpstreamApiError(
      503,
      'Server vision API key is not configured. Set VISION_API_KEY in Vercel Environment Variables or enable Demo/BYOK mode.'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (config.provider === 'gemini') {
      const parts: Array<Record<string, unknown>> = [{ text: userPrompt }];
      for (const img of images) {
        parts.push({
          inline_data: {
            mime_type: img.mimeType,
            data: extractBase64(img.dataUrl),
          },
        });
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (response.status === 429) {
        throw new UpstreamApiError(429, 'Vision API rate limit or quota exceeded. Please wait a minute and retry.');
      }
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new UpstreamApiError(502, `Gemini API error (${response.status}): ${errText.slice(0, 260)}`);
      }

      const json = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      if (!text.trim()) {
        throw new UpstreamApiError(502, 'Gemini returned an empty response. Try clearer photos or fewer pages.');
      }
      return text;
    }

    // OpenAI-compatible provider (e.g., OpenAI, OpenRouter, Groq, Azure compatible endpoint)
    const content: Array<Record<string, unknown>> = [{ type: 'text', text: userPrompt }];
    for (const img of images) {
      content.push({
        type: 'image_url',
        image_url: { url: img.dataUrl },
      });
    }

    const baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model,
        temperature,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content },
        ],
      }),
    });

    if (response.status === 429) {
      throw new UpstreamApiError(429, 'Vision API rate limit or quota exceeded. Please wait and retry.');
    }
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new UpstreamApiError(502, `Upstream API error (${response.status}): ${errText.slice(0, 260)}`);
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content ?? '';
    if (!text.trim()) {
      throw new UpstreamApiError(502, 'Upstream model returned an empty response.');
    }
    return text;
  } catch (err) {
    if (err instanceof UpstreamApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new UpstreamApiError(504, 'Upstream AI request timed out. Try fewer pages or Two-Step Notes Mode.');
    }
    throw new UpstreamApiError(502, err instanceof Error ? err.message : 'Unexpected upstream API failure.');
  } finally {
    clearTimeout(timer);
  }
}

export function handleApiError(res: VercelResponse, err: unknown): void {
  if (err instanceof UpstreamApiError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : 'Internal server error.';
  res.status(500).json({ error: message });
}
