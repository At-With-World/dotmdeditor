import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export interface ToastMessage {
  readonly id: string;
  readonly type: 'success' | 'error';
  readonly message: string;
}

interface ToastContainerProps {
  readonly toasts: readonly ToastMessage[];
  readonly onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-16 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="alert"
          className={`pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl border shadow-lg text-xs backdrop-blur-sm ${
            toast.type === 'error'
              ? 'border-error/50 bg-red-50/95 dark:bg-red-950/90 text-red-800 dark:text-red-200'
              : 'border-success/50 bg-emerald-50/95 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 text-error mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-success mt-0.5" />
          )}
          <span className="flex-1 leading-relaxed">{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
