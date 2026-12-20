import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="no-print fixed top-16 right-3 left-3 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => {
        const tone =
          t.type === 'success'
            ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
            : t.type === 'error'
              ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
              : t.type === 'warning'
                ? 'border-amber-500/40 bg-amber-950/90 text-amber-100'
                : 'border-indigo-500/40 bg-slate-900/95 text-slate-100';
        const Icon =
          t.type === 'success' ? CheckCircle2 : t.type === 'info' ? Info : AlertCircle;
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-xl backdrop-blur text-sm ${tone}`}
          >
            <Icon className="w-4 h-4 mt-0.5 shrink-0" />
            <span className="flex-1 leading-snug">{t.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="opacity-70 hover:opacity-100 p-0.5"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
