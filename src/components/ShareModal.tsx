import React, { useCallback, useEffect, useReducer, useRef } from 'react';
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ShareExpiryOption } from '../domain/entities/share';
import {
  createInitialShareModalState,
  shareModalReducer,
} from '../domain/state-machines/share-modal.machine';
import { useClipboardCopy } from '../lib/use-clipboard';
import {
  enableDocumentShareFn,
  getDocumentShareFn,
  regenerateShareTokenFn,
  revokeDocumentShareFn,
  updateShareAllowDownloadFn,
  updateShareAllowDownloadPdfFn,
  updateShareExpiryFn,
} from '../server/share.functions';

interface ShareModalProps {
  readonly isOpen: boolean;
  readonly documentId: string;
  readonly documentTitle: string;
  readonly isOnline: boolean;
  readonly onClose: () => void;
  readonly onShareStateChange: (documentId: string, isShared: boolean) => void;
  readonly onToast: (type: 'success' | 'error', message: string) => void;
}

const EXPIRY_OPTIONS: ReadonlyArray<{
  readonly value: ShareExpiryOption;
  readonly label: string;
}> = [
  { value: 'never', label: 'Never expires' },
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  documentId,
  documentTitle,
  isOnline,
  onClose,
  onShareStateChange,
  onToast,
}) => {
  const [state, dispatch] = useReducer(
    shareModalReducer,
    undefined,
    createInitialShareModalState,
  );
  const { copied, copy, reset: resetCopy } = useClipboardCopy();

  const onShareStateChangeRef = useRef(onShareStateChange);
  const onToastRef = useRef(onToast);
  onShareStateChangeRef.current = onShareStateChange;
  onToastRef.current = onToast;

  const requestIdRef = useRef(0);

  const loadShare = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    dispatch({ type: 'LOAD_START' });
    resetCopy();

    try {
      const info = await getDocumentShareFn({ data: { documentId } });
      if (requestIdRef.current !== reqId) return;
      dispatch({ type: 'LOAD_SUCCESS', shareInfo: info });
      onShareStateChangeRef.current(documentId, info !== null && info.isActive);
    } catch (err: unknown) {
      if (requestIdRef.current !== reqId) return;
      const message =
        err instanceof Error ? err.message : 'Failed to load sharing settings.';
      dispatch({ type: 'LOAD_FAILURE', error: message });
      onToastRef.current('error', message);
    }
  }, [documentId, resetCopy]);

  // Fetch share status only when the modal opens or documentId changes
  useEffect(() => {
    if (!isOpen) return;
    void loadShare();

    return () => {
      // Invalidate any in-flight load request on close/unmount
      requestIdRef.current += 1;
    };
  }, [isOpen, loadShare]);

  // Escape key handler in its own effect so callback identity never re-triggers fetch
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const isShared = state.status === 'shared';
  const isMutating =
    (state.status === 'private' && state.isMutating) ||
    (state.status === 'shared' && state.substate === 'mutating');
  const confirmRotate =
    state.status === 'shared' && state.substate === 'confirming_rotate';

  const publicUrl =
    state.status === 'shared' && typeof window !== 'undefined'
      ? `${window.location.origin}/s/${state.shareInfo.shareToken}`
      : '';

  const handleToggleShare = async () => {
    if (!isOnline) {
      onToast('error', "You're offline. Reconnect to change sharing settings.");
      return;
    }

    dispatch({ type: 'MUTATION_START' });
    try {
      if (isShared) {
        await revokeDocumentShareFn({ data: { documentId } });
        dispatch({ type: 'SHARE_REVOKED' });
        resetCopy();
        onShareStateChange(documentId, false);
        onToast('success', 'Sharing turned off. Old links no longer work.');
      } else {
        const created = await enableDocumentShareFn({
          data: {
            documentId,
            expiry: state.expiry,
            allowDownload: state.allowDownload,
            allowDownloadPdf: state.allowDownloadPdf,
          },
        });
        dispatch({ type: 'SHARE_ENABLED', shareInfo: created });
        onShareStateChange(documentId, true);
        onToast('success', 'Share link created');
      }
    } catch (err: unknown) {
      dispatch({ type: 'MUTATION_FAILURE' });
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to update sharing settings.',
      );
    }
  };

  const handleExpiryChange = async (nextExpiry: ShareExpiryOption) => {
    dispatch({ type: 'SET_EXPIRY', expiry: nextExpiry });
    if (!isShared) return;

    if (!isOnline) {
      onToast('error', "You're offline. Reconnect to update link expiration.");
      return;
    }

    dispatch({ type: 'MUTATION_START' });
    try {
      const updated = await updateShareExpiryFn({
        data: { documentId, expiry: nextExpiry },
      });
      dispatch({ type: 'SHARE_UPDATED', shareInfo: updated });
      onToast(
        'success',
        nextExpiry === 'never'
          ? 'Link expiration removed.'
          : 'Link expiration updated.',
      );
    } catch (err: unknown) {
      dispatch({ type: 'MUTATION_FAILURE' });
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to update link expiration.',
      );
    }
  };

  const handleToggleAllowDownload = async () => {
    const nextAllowDownload = !state.allowDownload;
    dispatch({ type: 'SET_ALLOW_DOWNLOAD', allowDownload: nextAllowDownload });
    if (!isShared) return;

    if (!isOnline) {
      dispatch({ type: 'MUTATION_FAILURE' });
      onToast('error', "You're offline. Reconnect to update download settings.");
      return;
    }

    dispatch({ type: 'MUTATION_START' });
    try {
      const updated = await updateShareAllowDownloadFn({
        data: { documentId, allowDownload: nextAllowDownload },
      });
      dispatch({ type: 'SHARE_UPDATED', shareInfo: updated });
      onToast(
        'success',
        nextAllowDownload
          ? 'Readers can now download this note as .md.'
          : 'Markdown downloads turned off for readers.',
      );
    } catch (err: unknown) {
      dispatch({ type: 'MUTATION_FAILURE' });
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to update download permission.',
      );
    }
  };

  const handleToggleAllowDownloadPdf = async () => {
    const nextAllowDownloadPdf = !state.allowDownloadPdf;
    dispatch({
      type: 'SET_ALLOW_DOWNLOAD_PDF',
      allowDownloadPdf: nextAllowDownloadPdf,
    });
    if (!isShared) return;

    if (!isOnline) {
      dispatch({ type: 'MUTATION_FAILURE' });
      onToast('error', "You're offline. Reconnect to update PDF download settings.");
      return;
    }

    dispatch({ type: 'MUTATION_START' });
    try {
      const updated = await updateShareAllowDownloadPdfFn({
        data: { documentId, allowDownloadPdf: nextAllowDownloadPdf },
      });
      dispatch({ type: 'SHARE_UPDATED', shareInfo: updated });
      onToast(
        'success',
        nextAllowDownloadPdf
          ? 'Readers can now download this note as PDF.'
          : 'PDF downloads turned off for readers.',
      );
    } catch (err: unknown) {
      dispatch({ type: 'MUTATION_FAILURE' });
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to update PDF download permission.',
      );
    }
  };

  const handleRegenerateToken = async () => {
    if (!isOnline) {
      onToast('error', "You're offline. Reconnect to replace the link.");
      return;
    }

    dispatch({ type: 'MUTATION_START' });
    try {
      const rotated = await regenerateShareTokenFn({ data: { documentId } });
      dispatch({ type: 'SHARE_UPDATED', shareInfo: rotated });
      resetCopy();
      onToast('success', 'New link created. The old link no longer works.');
    } catch (err: unknown) {
      dispatch({ type: 'MUTATION_FAILURE' });
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to regenerate link.',
      );
    }
  };

  const handleCopyLink = async () => {
    if (!publicUrl) return;
    const ok = await copy(publicUrl);
    if (!ok) {
      onToast('error', 'Could not copy the link. Select and copy it manually.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4 micro-backdrop-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark shadow-2xl overflow-hidden micro-dialog-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border-light dark:border-border-dark">
          <div className="min-w-0">
            <h2
              id="share-modal-title"
              className="text-base font-medium text-text-primary-light dark:text-text-primary-dark"
            >
              Share note
            </h2>
            <p className="text-xs text-text-muted-light dark:text-text-muted-dark truncate mt-0.5">
              {documentTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark transition-colors cursor-pointer"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {state.status === 'loading' ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-text-secondary-light dark:text-text-secondary-dark">
              <Loader2 className="w-5 h-5 animate-spin text-brand-500" />
              <span>Loading sharing settings...</span>
            </div>
          ) : state.status === 'load_error' ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-xs text-error">{state.error}</p>
              <button
                type="button"
                onClick={() => void loadShare()}
                className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg text-xs font-medium bg-brand-500 hover:bg-brand-600 text-white transition-colors cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              {/* Public Toggle Row */}
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isShared
                        ? 'bg-emerald-500/15 text-success'
                        : 'bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark'
                    }`}
                  >
                    {isShared ? (
                      <Globe className="w-4 h-4" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-text-primary-light dark:text-text-primary-dark">
                      {isShared ? 'Public link active' : 'Private note'}
                    </div>
                    <div className="text-xs text-text-secondary-light dark:text-text-secondary-dark">
                      {isShared
                        ? 'Anyone with the link can read this note.'
                        : 'Only you can see this note.'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isShared}
                  disabled={isMutating || !isOnline}
                  onClick={() => void handleToggleShare()}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 active:scale-95 cursor-pointer disabled:opacity-50 disabled:pointer-events-none ${
                    isShared
                      ? 'bg-brand-500'
                      : 'bg-border-light dark:bg-border-dark'
                  }`}
                  aria-label="Toggle public sharing"
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-200 ease-[var(--ease-calm)] ${
                      isShared ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Active Link Details */}
              {state.status === 'shared' && (
                <div className="space-y-3.5 micro-slide-down">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="public-share-url"
                      className="block text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark"
                    >
                      Share link
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="public-share-url"
                        type="text"
                        readOnly
                        value={publicUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs font-mono bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopyLink()}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-white micro-press shrink-0 cursor-pointer ${
                          copied
                            ? 'bg-success hover:bg-success'
                            : 'bg-brand-500 hover:bg-brand-600'
                        }`}
                        title="Copy URL"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 micro-check-draw" strokeWidth={2} />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <a
                        href={publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-lg border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark transition-colors shrink-0"
                        title="Open shared link in new tab"
                        aria-label="Open shared link in new tab"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Expiration selector */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 text-xs text-text-secondary-light dark:text-text-secondary-dark">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>Link expiration</span>
                    </div>
                    <select
                      value={state.expiry}
                      disabled={isMutating || !isOnline}
                      onChange={(e) =>
                        void handleExpiryChange(e.target.value as ShareExpiryOption)
                      }
                      aria-label="Link expiration"
                      className="px-2.5 py-1.5 rounded-lg text-xs bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark focus:outline-none focus:ring-2 focus:ring-brand-500/50 disabled:opacity-50"
                    >
                      {EXPIRY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {state.shareInfo.expiresAt && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      Active until {formatDateTime(state.shareInfo.expiresAt)}
                    </p>
                  )}

                  {/* Allow .md download toggle */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 text-xs text-text-secondary-light dark:text-text-secondary-dark">
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>Allow .md download</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={state.allowDownload}
                      disabled={isMutating || !isOnline}
                      onClick={() => void handleToggleAllowDownload()}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 active:scale-95 cursor-pointer disabled:opacity-50 disabled:pointer-events-none ${
                        state.allowDownload
                          ? 'bg-brand-500'
                          : 'bg-border-light dark:bg-border-dark'
                      }`}
                      aria-label="Toggle allow Markdown download"
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ease-[var(--ease-calm)] ${
                          state.allowDownload ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Allow PDF download toggle */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 text-xs text-text-secondary-light dark:text-text-secondary-dark">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>Allow PDF download</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={state.allowDownloadPdf}
                      disabled={isMutating || !isOnline}
                      onClick={() => void handleToggleAllowDownloadPdf()}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 active:scale-95 cursor-pointer disabled:opacity-50 disabled:pointer-events-none ${
                        state.allowDownloadPdf
                          ? 'bg-brand-500'
                          : 'bg-border-light dark:bg-border-dark'
                      }`}
                      aria-label="Toggle allow PDF download"
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ease-[var(--ease-calm)] ${
                          state.allowDownloadPdf ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Rotate Token */}
                  <div className="pt-2 border-t border-border-light dark:border-border-dark">
                    {confirmRotate ? (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-warning/40 text-xs micro-slide-down">
                        <span className="text-amber-800 dark:text-amber-300">
                          Replace this link? The current link will stop working.
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => dispatch({ type: 'CANCEL_ROTATE_CONFIRM' })}
                            className="px-2 py-1 rounded text-xs text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => void handleRegenerateToken()}
                            className="px-2.5 py-1 rounded text-xs font-medium bg-brand-500 hover:bg-brand-600 text-white cursor-pointer disabled:opacity-50"
                          >
                            Replace link
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isMutating || !isOnline}
                        onClick={() => dispatch({ type: 'REQUEST_ROTATE_CONFIRM' })}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Replace link</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Privacy Notice */}
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-muted-light/60 dark:bg-surface-muted-dark/60 text-xs text-text-secondary-light dark:text-text-secondary-dark">
                <ShieldCheck className="w-4 h-4 text-success shrink-0 mt-0.5" strokeWidth={1.5} />
                <p className="leading-relaxed">
                  Readers with this link can view this note, not edit it. Search engines
                  won&apos;t index it, and your other notes stay private.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
