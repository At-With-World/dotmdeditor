import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  enableDocumentShareFn,
  getDocumentShareFn,
  regenerateShareTokenFn,
  revokeDocumentShareFn,
  updateShareExpiryFn,
} from '../server/share.functions';
import type { DocumentShareInfo, ShareExpiryOption } from '../shared/types';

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
  const [shareInfo, setShareInfo] = useState<DocumentShareInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isMutating, setIsMutating] = useState(false);
  const [expiry, setExpiry] = useState<ShareExpiryOption>('never');
  const [copied, setCopied] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);

  const onShareStateChangeRef = useRef(onShareStateChange);
  const onToastRef = useRef(onToast);
  onShareStateChangeRef.current = onShareStateChange;
  onToastRef.current = onToast;

  // Fetch share status only when the modal opens or documentId changes
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    async function loadShare() {
      setIsLoading(true);
      setLoadError(null);
      setConfirmRotate(false);
      setCopied(false);
      try {
        const info = await getDocumentShareFn({ data: { documentId } });
        if (!cancelled) {
          setShareInfo(info);
          onShareStateChangeRef.current(documentId, info !== null && info.isActive);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : 'Failed to load sharing settings.';
          setLoadError(message);
          onToastRef.current('error', message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadShare();

    return () => {
      cancelled = true;
    };
  }, [documentId, isOpen, reloadNonce]);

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

  const isShared = shareInfo !== null && shareInfo.isActive;
  const publicUrl =
    isShared && typeof window !== 'undefined'
      ? `${window.location.origin}/s/${shareInfo.shareToken}`
      : '';

  const handleToggleShare = async () => {
    if (!isOnline) {
      onToast('error', 'Cannot change sharing settings while offline.');
      return;
    }

    setIsMutating(true);
    setConfirmRotate(false);
    try {
      if (isShared) {
        await revokeDocumentShareFn({ data: { documentId } });
        setShareInfo(null);
        onShareStateChange(documentId, false);
        onToast('success', 'Link turned off. Previous links no longer open this note.');
      } else {
        const created = await enableDocumentShareFn({
          data: { documentId, expiry },
        });
        setShareInfo(created);
        onShareStateChange(documentId, true);
        onToast('success', 'Share link created');
      }
    } catch (err: unknown) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to update sharing settings.',
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleExpiryChange = async (nextExpiry: ShareExpiryOption) => {
    setExpiry(nextExpiry);
    if (!isShared) return;

    if (!isOnline) {
      onToast('error', 'Cannot update link expiration while offline.');
      return;
    }

    setIsMutating(true);
    try {
      const updated = await updateShareExpiryFn({
        data: { documentId, expiry: nextExpiry },
      });
      setShareInfo(updated);
      onToast(
        'success',
        nextExpiry === 'never'
          ? 'Link expiration removed.'
          : 'Link expiration updated.',
      );
    } catch (err: unknown) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to update link expiration.',
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleRegenerateToken = async () => {
    if (!isOnline) {
      onToast('error', 'Cannot regenerate link while offline.');
      return;
    }

    setIsMutating(true);
    setConfirmRotate(false);
    try {
      const rotated = await regenerateShareTokenFn({ data: { documentId } });
      setShareInfo(rotated);
      setCopied(false);
      onToast('success', 'New share link created. The old link no longer works.');
    } catch (err: unknown) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to regenerate link.',
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleCopyLink = async () => {
    if (!publicUrl) return;
    try {
      await window.navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      onToast('success', 'Link copied');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('error', 'Could not copy the link. Please copy it manually.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark shadow-2xl overflow-hidden"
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
          {isLoading ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-text-secondary-light dark:text-text-secondary-dark">
              <Loader2 className="w-5 h-5 animate-spin text-brand-500" />
              <span>Loading sharing settings...</span>
            </div>
          ) : loadError ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-xs text-error">{loadError}</p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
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
                      {isShared ? 'Public link active' : 'Private document'}
                    </div>
                    <div className="text-xs text-text-secondary-light dark:text-text-secondary-dark">
                      {isShared
                        ? 'Anyone with this unique link can view read-only'
                        : 'Only you can access this document'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isShared}
                  disabled={isMutating || !isOnline}
                  onClick={() => void handleToggleShare()}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none ${
                    isShared
                      ? 'bg-brand-500'
                      : 'bg-border-light dark:bg-border-dark'
                  }`}
                  aria-label="Toggle public sharing"
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      isShared ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Active Link Details */}
              {isShared && (
                <div className="space-y-3.5">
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
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-brand-500 hover:bg-brand-600 text-white transition-colors shrink-0 cursor-pointer"
                        title="Copy URL"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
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
                        title="Open public link in new tab"
                        aria-label="Open public link in new tab"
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
                      value={expiry}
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

                  {shareInfo.expiresAt && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      Active until {formatDateTime(shareInfo.expiresAt)}
                    </p>
                  )}

                  {/* Rotate Token */}
                  <div className="pt-2 border-t border-border-light dark:border-border-dark">
                    {confirmRotate ? (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-warning/40 text-xs">
                        <span className="text-amber-800 dark:text-amber-300">
                          Replace the old link with a new one?
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmRotate(false)}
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
                            Confirm
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isMutating || !isOnline}
                        onClick={() => setConfirmRotate(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Create a new link</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Privacy Notice */}
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-muted-light/60 dark:bg-surface-muted-dark/60 text-xs text-text-secondary-light dark:text-text-secondary-dark">
                <ShieldCheck className="w-4 h-4 text-success shrink-0 mt-0.5" strokeWidth={1.5} />
                <p className="leading-relaxed">
                  Anyone with this link can read this note, but cannot edit it. It stays hidden
                  from search engines and keeps your other notes private.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
