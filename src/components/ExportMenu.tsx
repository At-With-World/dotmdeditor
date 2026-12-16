import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FileCode2,
  FileText,
  Loader2,
} from 'lucide-react';
import { useActionFeedback } from '../lib/use-action-feedback';

interface ExportMenuProps {
  readonly allowMarkdown?: boolean;
  readonly allowPdf?: boolean;
  readonly isExportingPdf?: boolean;
  readonly onExportMarkdown?: () => void;
  readonly onExportPdf?: () => void;
  readonly compactLabel?: boolean;
}

export const ExportMenu: React.FC<ExportMenuProps> = ({
  allowMarkdown = false,
  allowPdf = false,
  isExportingPdf = false,
  onExportMarkdown,
  onExportPdf,
  compactLabel = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const downloadFeedback = useActionFeedback(1800);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (!allowMarkdown && !allowPdf) {
    return null;
  }

  const handleMarkdown = () => {
    setIsOpen(false);
    onExportMarkdown?.();
    downloadFeedback.confirm();
  };

  const handlePdf = () => {
    setIsOpen(false);
    onExportPdf?.();
  };

  const labelVisibilityClass = compactLabel ? 'hidden lg:inline' : 'hidden sm:inline';

  // Direct single-click button when only one format is enabled
  if (allowMarkdown && !allowPdf) {
    return (
      <button
        type="button"
        onClick={handleMarkdown}
        className={`h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-lg text-xs font-medium border micro-press cursor-pointer ${
          downloadFeedback.isConfirmed
            ? 'border-success/40 bg-emerald-500/10 text-success'
            : 'border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark'
        }`}
        title="Download Markdown (.md)"
      >
        {downloadFeedback.isConfirmed ? (
          <Check
            key={`md-check-${downloadFeedback.cycle}`}
            className="w-3.5 h-3.5 micro-check-draw"
            strokeWidth={2}
          />
        ) : (
          <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
        )}
        <span className={labelVisibilityClass}>
          {downloadFeedback.isConfirmed ? 'Downloaded' : 'Download .md'}
        </span>
      </button>
    );
  }

  if (allowPdf && !allowMarkdown) {
    return (
      <button
        type="button"
        disabled={isExportingPdf}
        onClick={handlePdf}
        className="h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-lg text-xs font-medium border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark micro-press cursor-pointer disabled:opacity-50"
        title="Export as PDF (.pdf)"
      >
        {isExportingPdf ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
        ) : (
          <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
        )}
        <span className={labelVisibilityClass}>
          {isExportingPdf ? 'Preparing PDF...' : 'Download PDF'}
        </span>
      </button>
    );
  }

  // Dropdown menu when both Markdown and PDF are available
  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        disabled={isExportingPdf}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={`h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-lg text-xs font-medium border micro-press cursor-pointer disabled:opacity-50 ${
          downloadFeedback.isConfirmed
            ? 'border-success/40 bg-emerald-500/10 text-success'
            : 'border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark'
        }`}
        title="Export or download note"
      >
        {isExportingPdf ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
        ) : downloadFeedback.isConfirmed ? (
          <Check
            key={`dl-check-${downloadFeedback.cycle}`}
            className="w-3.5 h-3.5 micro-check-draw"
            strokeWidth={2}
          />
        ) : (
          <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
        )}
        <span className={labelVisibilityClass}>
          {isExportingPdf
            ? 'Preparing PDF'
            : downloadFeedback.isConfirmed
              ? 'Downloaded'
              : 'Export'}
        </span>
        <ChevronDown
          className={`w-3 h-3 opacity-70 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
          strokeWidth={1.75}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 mt-1.5 w-48 rounded-xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark shadow-lg py-1 z-50 micro-slide-down"
        >
          <button
            type="button"
            role="menuitem"
            onClick={handlePdf}
            className="w-full px-3 py-2 text-left text-xs flex items-center gap-2.5 text-text-primary-light dark:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark transition-colors cursor-pointer"
          >
            <FileText
              className="w-3.5 h-3.5 text-brand-500 dark:text-accent-soft shrink-0"
              strokeWidth={1.5}
            />
            <div className="min-w-0">
              <div className="font-medium">Export as PDF</div>
              <div className="text-[11px] text-text-muted-light dark:text-text-muted-dark">
                Print-ready document
              </div>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleMarkdown}
            className="w-full px-3 py-2 text-left text-xs flex items-center gap-2.5 text-text-primary-light dark:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark transition-colors cursor-pointer"
          >
            <FileCode2
              className="w-3.5 h-3.5 text-text-secondary-light dark:text-text-secondary-dark shrink-0"
              strokeWidth={1.5}
            />
            <div className="min-w-0">
              <div className="font-medium">Download Markdown</div>
              <div className="text-[11px] text-text-muted-light dark:text-text-muted-dark">
                Source file (.md)
              </div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
};
