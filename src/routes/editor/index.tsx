import React, { useEffect } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { Clock, FileText, Plus } from 'lucide-react';
import { useEditorLayout } from '../../components/EditorLayoutContext';

export const Route = createFileRoute('/editor/')({
  component: EditorDashboardPage,
});

function EditorDashboardPage() {
  const { user, documents, isCreating, createNewDocument, setActiveControls } =
    useEditorLayout();

  useEffect(() => {
    setActiveControls(null);
  }, [setActiveControls]);

  if (documents.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
        <div className="max-w-md w-full text-center space-y-5">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-brand-500/12 text-brand-500 flex items-center justify-center">
            <FileText className="w-12 h-12" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-text-primary-light dark:text-text-primary-dark">
              Welcome, {user.name}
            </h1>
            <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark leading-relaxed">
              No documents found. Start your advanced Markdown journey with YAML
              Frontmatter, Mermaid diagrams, and KaTeX math by creating your first file.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void createNewDocument()}
            disabled={isCreating}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white transition-colors shadow-xs disabled:opacity-60 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {isCreating ? 'Creating Document...' : 'Create New Markdown Document'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 sm:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border-light dark:border-border-dark pb-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Welcome back, {user.name}
            </h1>
            <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark mt-1">
              Select a document from your Cloudflare D1 workspace or create a new one.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void createNewDocument()}
            disabled={isCreating}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white transition-colors shrink-0 disabled:opacity-60 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isCreating ? 'Creating...' : 'Create New Document'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => (
            <Link
              key={doc.id}
              to="/editor/$docId"
              params={{ docId: doc.id }}
              className="group rounded-xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark p-4 hover:border-brand-500/60 transition-all flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-brand-500">
                  <FileText className="w-4 h-4 shrink-0" />
                  <h2 className="font-semibold text-sm text-text-primary-light dark:text-text-primary-dark group-hover:text-brand-500 transition-colors truncate">
                    {doc.title}.md
                  </h2>
                </div>
                <p className="text-xs text-text-secondary-light dark:text-text-secondary-dark line-clamp-3 font-mono leading-relaxed">
                  {doc.bodyContent || doc.rawContent || 'Empty document'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-text-secondary-light dark:text-text-secondary-dark pt-2 border-t border-border-light/70 dark:border-border-dark/70">
                <Clock className="w-3 h-3" />
                <span>Updated {new Date(doc.updatedAt).toLocaleString()}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
