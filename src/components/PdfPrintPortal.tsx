import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { parseFrontmatter, sanitizeFilename } from '../domain/services/markdown';
import { MarkdownPreview } from './MarkdownPreview';

interface PdfPrintPortalProps {
  readonly isOpen: boolean;
  readonly title: string;
  readonly rawContent: string;
  readonly onDone: () => void;
}

const MAX_WAIT_MS = 2500;
const POLL_INTERVAL_MS = 60;

export const PdfPrintPortal: React.FC<PdfPrintPortalProps> = ({
  isOpen,
  title,
  rawContent,
  onDone,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const hasLeadingH1 = useMemo(() => {
    const { bodyContent } = parseFrontmatter(rawContent);
    return /^\s*#\s+/.test(bodyContent);
  }, [rawContent]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    let cancelled = false;
    let printTriggered = false;
    const originalTitle = document.title;
    const pdfBaseName = sanitizeFilename(title, 'pdf').replace(/\.pdf$/i, '');

    const cleanupAndFinish = () => {
      document.title = originalTitle;
      window.removeEventListener('afterprint', handleAfterPrint);
      if (!cancelled) {
        onDoneRef.current();
      }
    };

    const handleAfterPrint = () => {
      cleanupAndFinish();
    };

    const isSheetReady = (): boolean => {
      const container = sheetRef.current;
      if (!container) return false;
      const pendingMermaid = container.querySelector('[data-mermaid-status="rendering"]');
      if (pendingMermaid) return false;
      const images = Array.from(container.querySelectorAll('img'));
      if (images.some((img) => !img.complete)) return false;
      return true;
    };

    const triggerPrint = () => {
      if (cancelled || printTriggered) return;
      printTriggered = true;
      document.title = pdfBaseName;
      window.addEventListener('afterprint', handleAfterPrint);

      // Allow one animation frame for fonts/SVGs to settle before opening the print dialog
      window.requestAnimationFrame(() => {
        if (cancelled) {
          document.title = originalTitle;
          window.removeEventListener('afterprint', handleAfterPrint);
          return;
        }
        window.print();
        // Fallback for browsers where afterprint fires inconsistently
        window.setTimeout(() => {
          cleanupAndFinish();
        }, 500);
      });
    };

    const startedAt = Date.now();
    const pollId = window.setInterval(() => {
      if (cancelled) {
        window.clearInterval(pollId);
        return;
      }
      if (isSheetReady() || Date.now() - startedAt >= MAX_WAIT_MS) {
        window.clearInterval(pollId);
        triggerPrint();
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      document.title = originalTitle;
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [isOpen, title]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={sheetRef}
      className="pdf-print-sheet"
      aria-hidden="true"
    >
      {!hasLeadingH1 && title.trim() && (
        <div className="mb-8 pb-4 border-b border-border-light">
          <h1 className="font-serif text-3xl font-medium tracking-tight text-text-primary-light break-words">
            {title}
          </h1>
        </div>
      )}
      <MarkdownPreview rawContent={rawContent} theme="light" forceLight />
    </div>,
    document.body,
  );
};
