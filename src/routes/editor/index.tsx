import React, { useEffect } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { FileText, Plus } from 'lucide-react';
import { useEditorLayout } from '../../components/EditorLayoutContext';
import {
  countWords,
  extractPlainExcerpt,
  formatRelativeTime,
} from '../../lib/markdown';

export const Route = createFileRoute('/editor/')({
  component: EditorDashboardPage,
});

function EditorDashboardPage() {
  const { documents, isCreating, createNewDocument, setActiveControls } =
    useEditorLayout();

  useEffect(() => {
    setActiveControls(null);
  }, [setActiveControls]);

  if (documents.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
        <div className="max-w-sm w-full text-center space-y-5">
          <div className="mx-auto w-12 h-12 rounded-xl bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark flex items-center justify-center">
            <FileText className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div className="space-y-2">
            <h1 className="font-serif text-3xl font-medium tracking-tight text-text-primary-light dark:text-text-primary-dark">
              Your writing space
            </h1>
            <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark leading-relaxed">
              You have no notes yet. Start a new page and your work will save as you type.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void createNewDocument()}
            disabled={isCreating}
            className="h-10 inline-flex items-center justify-center gap-2 px-5 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] duration-150 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>{isCreating ? 'Creating' : 'Create your first note'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 sm:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-border-light dark:border-border-dark pb-6">
          <div className="space-y-1">
            <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-text-primary-light dark:text-text-primary-dark">
              Documents
            </h1>
            <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark">
              Pick a note to continue writing or start a fresh page.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void createNewDocument()}
            disabled={isCreating}
            className="h-9 inline-flex items-center justify-center gap-2 px-4 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] duration-150 shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>{isCreating ? 'Creating' : 'New note'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => {
            const excerpt = extractPlainExcerpt(doc.rawContent);
            const words = countWords(doc.rawContent);
            const updatedLabel = formatRelativeTime(doc.updatedAt);

            return (
              <Link
                key={doc.id}
                to="/editor/$docId"
                params={{ docId: doc.id }}
                className="group rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark p-5 hover:border-text-muted-light/60 dark:hover:border-text-muted-dark/60 hover:-translate-y-0.5 transition-[border-color,transform] duration-150 flex flex-col justify-between gap-4 shadow-[0_1px_2px_rgba(28,25,22,0.04)] dark:shadow-none"
              >
                <div className="space-y-2">
                  <h2 className="font-medium text-base text-text-primary-light dark:text-text-primary-dark group-hover:text-brand-500 dark:group-hover:text-accent-soft transition-colors duration-150 truncate">
                    {doc.title}
                  </h2>
                  <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark line-clamp-3 leading-relaxed">
                    {excerpt || 'Empty note'}
                  </p>
                </div>

                <div className="flex items-center justify-between text-xs text-text-muted-light dark:text-text-muted-dark pt-3 border-t border-border-light dark:border-border-dark tabular-nums">
                  <span>{updatedLabel}</span>
                  <span>
                    {words} {words === 1 ? 'word' : 'words'}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
