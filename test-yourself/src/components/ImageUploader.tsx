import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Camera,
  Contrast,
  ImagePlus,
  RotateCw,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import type { CompressedPhoto, CompressionPreset } from '../types';
import {
  COMPRESSION_PRESETS,
  SAFE_PAYLOAD_BUDGET_BYTES,
  compressImageFile,
  formatBytes,
} from '../utils/imageCompressor';

interface ImageUploaderProps {
  photos: CompressedPhoto[];
  onChange: (photos: CompressedPhoto[]) => void;
  preset: CompressionPreset;
  onPresetChange: (preset: CompressionPreset) => void;
  maxImages: number;
  title?: string;
  subtitle?: string;
  onSuggestTwoStep?: () => void;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({
  photos,
  onChange,
  preset,
  onPresetChange,
  maxImages,
  title = 'Upload Textbook / Note Photos',
  subtitle = 'Gallery multi-select or direct camera capture. Photos are compressed safely on your device.',
  onSuggestTwoStep,
}) => {
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState<CompressedPhoto | null>(null);
  const [globalInkBoost, setGlobalInkBoost] = useState(false);

  const totalCompressed = photos.reduce((s, p) => s + p.compressedBytes, 0);
  const budgetPct = Math.min(100, Math.round((totalCompressed / SAFE_PAYLOAD_BUDGET_BYTES) * 100));
  const overBudget = totalCompressed > SAFE_PAYLOAD_BUDGET_BYTES;
  const overCount = photos.length > maxImages;

  const handleFiles = async (fileList: FileList | null): Promise<void> => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    setBusy(true);
    try {
      const added: CompressedPhoto[] = [];
      for (const file of Array.from(fileList)) {
        if (!file.type.startsWith('image/')) continue;
        const compressed = await compressImageFile(file, {
          preset,
          rotation: 0,
          inkBoost: globalInkBoost,
        });
        added.push(compressed);
      }
      if (added.length > 0) {
        onChange([...photos, ...added]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to compress one or more photos.');
    } finally {
      setBusy(false);
      if (galleryRef.current) galleryRef.current.value = '';
      if (cameraRef.current) cameraRef.current.value = '';
    }
  };

  const reprocessPhoto = async (
    idx: number,
    nextRotation: number,
    nextInkBoost: boolean,
    nextPreset: CompressionPreset = preset
  ): Promise<void> => {
    const target = photos[idx];
    if (!target || !target.originalFile) return;
    setBusy(true);
    try {
      const updated = await compressImageFile(target.originalFile, {
        preset: nextPreset,
        rotation: nextRotation,
        inkBoost: nextInkBoost,
        existingId: target.id,
      });
      const copy = [...photos];
      copy[idx] = updated;
      onChange(copy);
    } catch {
      setError('Could not reprocess image.');
    } finally {
      setBusy(false);
    }
  };

  const move = (idx: number, dir: -1 | 1): void => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= photos.length) return;
    const copy = [...photos];
    [copy[idx], copy[targetIdx]] = [copy[targetIdx], copy[idx]];
    onChange(copy);
  };

  const remove = (idx: number): void => {
    onChange(photos.filter((_, i) => i !== idx));
  };

  const handlePresetSwitch = async (next: CompressionPreset): Promise<void> => {
    onPresetChange(next);
    if (photos.length === 0) return;
    setBusy(true);
    try {
      const updated = await Promise.all(
        photos.map((p) =>
          p.originalFile
            ? compressImageFile(p.originalFile, {
                preset: next,
                rotation: p.rotation,
                inkBoost: p.inkBoost,
                existingId: p.id,
              })
            : Promise.resolve(p)
        )
      );
      onChange(updated);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#131B2E]/90 p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-white text-base">{title}</h3>
          <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setGlobalInkBoost((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            globalInkBoost
              ? 'border-indigo-500/60 bg-indigo-500/20 text-indigo-200'
              : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Contrast className="w-3.5 h-3.5" />
          Ink Boost {globalInkBoost ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Compression Preset Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {(Object.keys(COMPRESSION_PRESETS) as CompressionPreset[]).map((key) => {
          const item = COMPRESSION_PRESETS[key];
          const active = preset === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => void handlePresetSwitch(key)}
              className={`text-left rounded-xl border p-2.5 transition ${
                active
                  ? 'border-indigo-500 bg-indigo-500/15 text-white'
                  : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-semibold">{item.label}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Upload Action Buttons */}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => galleryRef.current?.click()}
          className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition"
        >
          <ImagePlus className="w-4 h-4" />
          {busy ? 'Compressing...' : 'Select Photos'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => cameraRef.current?.click()}
          className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-slate-100 transition"
        >
          <Camera className="w-4 h-4" />
          Capture Camera
        </button>
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Live Payload Budget Bar */}
      {photos.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="text-slate-300 font-medium">
              {photos.length} / {maxImages} pages • Payload: {formatBytes(totalCompressed)} / {formatBytes(SAFE_PAYLOAD_BUDGET_BYTES)}
            </span>
            <span className={overBudget || overCount ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
              {overBudget || overCount ? 'Exceeds safe limit' : 'Ready to upload'}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all ${
                overBudget || overCount ? 'bg-rose-500' : budgetPct > 75 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          {(overBudget || overCount) && onSuggestTwoStep && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/40 p-2.5 text-xs text-amber-200">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Batch exceeds safe request size. Extract notes in smaller batches to avoid HTTP 413.
              </span>
              <button
                type="button"
                onClick={onSuggestTwoStep}
                className="rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 px-2.5 py-1 font-semibold text-amber-100"
              >
                Use Two-Step Mode
              </button>
            </div>
          )}
        </div>
      )}

      {/* Photo Page Deck */}
      {photos.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {photos.map((photo, idx) => (
            <div
              key={photo.id}
              className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden flex flex-col"
            >
              <div className="relative h-40 bg-slate-950 flex items-center justify-center overflow-hidden">
                <img
                  src={photo.dataUrl}
                  alt={`Page ${idx + 1}`}
                  className="max-h-full max-w-full object-contain"
                />
                <span className="absolute top-2 left-2 rounded-md bg-slate-950/85 border border-slate-700 px-2 py-0.5 text-[11px] font-semibold text-white">
                  Page {idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(photo)}
                  className="absolute top-2 right-2 rounded-md bg-slate-950/85 border border-slate-700 p-1 text-slate-200 hover:text-white"
                  title="Inspect photo"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                  <span className="truncate max-w-[130px]">{photo.name}</span>
                  <span className="text-emerald-400 font-medium">
                    {formatBytes(photo.originalBytes)} → {formatBytes(photo.compressedBytes)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => move(idx, -1)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === photos.length - 1}
                      onClick={() => move(idx, 1)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void reprocessPhoto(idx, (photo.rotation + 90) % 360, photo.inkBoost)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                      title="Rotate 90°"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void reprocessPhoto(idx, photo.rotation, !photo.inkBoost)}
                      className={`p-1.5 rounded-lg border text-xs ${
                        photo.inkBoost
                          ? 'border-indigo-500/60 bg-indigo-500/20 text-indigo-200'
                          : 'border-transparent bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                      title="Toggle ink contrast boost"
                    >
                      <Contrast className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(idx)}
                    className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300"
                    title="Remove photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full-Screen Inspect Preview Modal */}
      {previewPhoto && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/90 flex flex-col p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div className="flex items-center justify-between text-white mb-2">
            <span className="text-sm font-medium truncate">
              {previewPhoto.name} • {previewPhoto.width}×{previewPhoto.height}px • {formatBytes(previewPhoto.compressedBytes)}
            </span>
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-auto flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <img
              src={previewPhoto.dataUrl}
              alt="Full page inspection"
              className="max-w-full max-h-full object-contain rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
};
