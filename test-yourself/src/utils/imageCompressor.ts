import type { CompressedPhoto, CompressionPreset } from '../types';

export const SAFE_PAYLOAD_BUDGET_BYTES = 3_800_000; // 3.8 MB safe budget under Vercel 4.5 MB cap

export const COMPRESSION_PRESETS: Record<
  CompressionPreset,
  { label: string; desc: string; maxEdge: number; quality: number }
> = {
  balanced: {
    label: 'Balanced (Recommended)',
    desc: 'Max 1400 px • Quality 0.76',
    maxEdge: 1400,
    quality: 0.76,
  },
  clarity: {
    label: 'High Text Clarity',
    desc: 'Max 1600 px • Quality 0.84 (Dense/Handwriting)',
    maxEdge: 1600,
    quality: 0.84,
  },
  compact: {
    label: 'Compact (Many Pages)',
    desc: 'Max 1100 px • Quality 0.68',
    maxEdge: 1100,
    quality: 0.68,
  },
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64Length = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  return Math.round((base64Length * 3) / 4);
}

async function loadImageSource(file: File | Blob): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

function applyInkBoost(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    // Gentle grayscale + contrast boost that keeps pencil strokes, subscripts, and minus signs intact
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // S-curve style contrast around midpoint 145
      const boosted = Math.max(0, Math.min(255, (lum - 135) * 1.48 + 145));
      d[i] = boosted;
      d[i + 1] = boosted;
      d[i + 2] = boosted;
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Ignore pixel manipulation failures on restricted canvases
  }
}

export async function compressImageFile(
  file: File,
  options: {
    preset: CompressionPreset;
    rotation?: number;
    inkBoost?: boolean;
    existingId?: string;
  }
): Promise<CompressedPhoto> {
  const { preset, rotation = 0, inkBoost = false, existingId } = options;
  const spec = COMPRESSION_PRESETS[preset];
  const { source, width, height, cleanup } = await loadImageSource(file);

  try {
    const normRot = ((rotation % 360) + 360) % 360;
    const isSideways = normRot === 90 || normRot === 270;
    const srcW = isSideways ? height : width;
    const srcH = isSideways ? width : height;

    const longest = Math.max(srcW, srcH);
    const scale = longest > spec.maxEdge ? spec.maxEdge / longest : 1;
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);

    ctx.save();
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate((normRot * Math.PI) / 180);
    const drawW = isSideways ? outH : outW;
    const drawH = isSideways ? outW : outH;
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    if (inkBoost) {
      applyInkBoost(ctx, outW, outH);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', spec.quality);
    const compressedBytes = estimateDataUrlBytes(dataUrl);

    return {
      id: existingId || `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name || 'page.jpg',
      originalBytes: file.size,
      compressedBytes,
      width: outW,
      height: outH,
      mimeType: 'image/jpeg',
      rotation: normRot,
      inkBoost,
      dataUrl,
      originalFile: file,
    };
  } finally {
    cleanup();
  }
}
