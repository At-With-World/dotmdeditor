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
          className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-3 rounded-xl border text-xs shadow-[0_8px_24px_rgba(28,25,22,0.08)] dark:shadow-none ${
            toast.type === 'error'
              ? 'border-error/30 bg-surface-light dark:bg-surface-dark text-text-primary-light dark:text-text-primary-dark'
              : 'border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark text-text-primary-light dark:text-text-primary-dark'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle
              className="w-4 h-4 shrink-0 text-error mt-0.5"
              strokeWidth={1.5}
            />
          ) : (
            <CheckCircle2
              className="w-4 h-4 shrink-0 text-success mt-0.5"
              strokeWidth={1.5}
            />
          )}
          <span className="flex-1 leading-relaxed">{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="p-0.5 rounded text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark transition-colors duration-150 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>
      ))}
    </div>
  );
};
