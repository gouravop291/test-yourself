import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getProviderConfig, setCorsHeaders } from './_lib/provider';

export default function handler(req: VercelRequest, res: VercelResponse): void {
  setCorsHeaders(res);
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed. Use GET.' });
    return;
  }
  const config = getProviderConfig();
  res.status(200).json({
    ok: true,
    app: 'test-yourself',
    configured: Boolean(config.apiKey),
    provider: config.provider,
    modelConfigured: Boolean(config.model),
    requiresPasscode: Boolean(config.passcode),
    maxImages: config.maxImages,
  });
}
