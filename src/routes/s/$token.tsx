import React, { useMemo } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import {
  Check,
  Clock,
  Copy,
  Download,
  Feather,
  FileLock2,
  Moon,
  Sun,
} from 'lucide-react';
import { MarkdownPreview } from '../../components/MarkdownPreview';
import {
  countWords,
  estimateReadingMinutes,
  formatRelativeTime,
} from '../../domain/services/markdown';
import { downloadMarkdownFile } from '../../infrastructure/browser/file-download';
import { useClipboardCopy } from '../../lib/use-clipboard';
import { useTheme } from '../../lib/use-theme';
import { getPublicDocumentByTokenFn } from '../../server/share.functions';

export const Route = createFileRoute('/s/$token')({
  loader: async ({ params }) => {
    const document = await getPublicDocumentByTokenFn({
      data: { token: params.token },
    });
    return { document };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData?.document
          ? `${loaderData.document.title} | dotmdeditor`
          : 'Shared note | dotmdeditor',
      },
      { name: 'robots', content: 'noindex, nofollow' },
      { name: 'referrer', content: 'no-referrer' },
    ],
  }),
  component: PublicSharedDocumentPage,
});

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function PublicSharedDocumentPage() {
  const { document } = Route.useLoaderData();
  const { theme, toggleTheme } = useTheme();
  const { copied, copy } = useClipboardCopy();

  const wordCount = useMemo(
    () => (document ? countWords(document.rawContent) : 0),
    [document],
  );
  const readingMinutes = estimateReadingMinutes(wordCount);

  const handleCopyUrl = async () => {
    if (typeof window === 'undefined') return;
    await copy(window.location.href);
  };

  if (!document) {
    return (
      <div className="min-h-screen flex flex-col bg-canvas-light dark:bg-canvas-dark text-text-primary-light dark:text-text-primary-dark">
        <header className="h-14 border-b border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark px-4 sm:px-6 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <Feather
              className="w-4 h-4 text-brand-500 dark:text-accent-soft"
              strokeWidth={1.5}
            />
            <span className="font-medium text-sm">dotmdeditor</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark transition-colors duration-150 cursor-pointer"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark p-6 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-xl bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark flex items-center justify-center">
              <FileLock2 className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-serif text-2xl font-medium text-text-primary-light dark:text-text-primary-dark">
                Note unavailable
              </h1>
              <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark">
                This shared link may have expired or been turned off by the author.
              </p>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center justify-center h-10 px-5 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 transition-opacity"
            >
              Open dotmdeditor
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface-light dark:bg-surface-dark text-text-primary-light dark:text-text-primary-dark">
      <header className="sticky top-0 z-20 h-14 border-b border-border-light dark:border-border-dark bg-surface-light/95 dark:bg-surface-dark/95 px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <Feather
              className="w-4 h-4 text-brand-500 dark:text-accent-soft"
              strokeWidth={1.5}
            />
            <span className="font-medium text-sm hidden sm:inline">dotmdeditor</span>
          </Link>
          <span
            aria-hidden="true"
            className="text-border-light dark:text-border-dark select-none"
          >
            /
          </span>
          <span className="text-sm font-medium truncate">{document.title}</span>
          <span className="hidden md:inline text-xs text-text-muted-light dark:text-text-muted-dark shrink-0">
            Read only
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark transition-colors duration-150 cursor-pointer"
            title="Copy link"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-success" strokeWidth={1.5} />
                <span className="hidden sm:inline text-success">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span className="hidden sm:inline">Copy link</span>
              </>
            )}
          </button>

          {document.allowDownload && (
            <button
              type="button"
              onClick={() => downloadMarkdownFile(document.title, document.rawContent)}
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark transition-colors duration-150 cursor-pointer"
              title="Download note"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Download</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark transition-colors duration-150 cursor-pointer"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-6 sm:px-8 py-10 sm:py-14">
        <div className="mb-8 pb-6 border-b border-border-light dark:border-border-dark space-y-2">
          <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-text-primary-light dark:text-text-primary-dark break-words">
            {document.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted-light dark:text-text-muted-dark tabular-nums">
            <span>Updated {formatRelativeTime(document.updatedAt)}</span>
            <span>
              {wordCount.toLocaleString()} {wordCount === 1 ? 'word' : 'words'}
            </span>
            {readingMinutes > 0 && <span>{readingMinutes} min read</span>}
            {document.expiresAt && (
              <span className="inline-flex items-center gap-1 text-warning">
                <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                Available until {formatDate(document.expiresAt)}
              </span>
            )}
          </div>
        </div>

        <MarkdownPreview rawContent={document.rawContent} theme={theme} />
      </main>

      <footer className="border-t border-border-light dark:border-border-dark py-4 px-6 text-center text-xs text-text-muted-light dark:text-text-muted-dark">
        Shared with{' '}
        <Link
          to="/login"
          className="font-medium text-text-primary-light dark:text-text-primary-dark hover:text-brand-500 dark:hover:text-accent-soft transition-colors"
        >
          dotmdeditor
        </Link>
      </footer>
    </div>
  );
}
