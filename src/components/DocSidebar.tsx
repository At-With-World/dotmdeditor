import React, { useMemo, useState } from 'react';
import {
  Check,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { MarkdownDocumentEntity } from '../shared/db/schema';

interface DocSidebarProps {
  readonly isOpen: boolean;
  readonly documents: readonly MarkdownDocumentEntity[];
  readonly activeDocId: string | null;
  readonly dirtyDocId: string | null;
  readonly userEmail: string;
  readonly isCreating: boolean;
  readonly onSelectDocument: (docId: string) => void;
  readonly onCreateDocument: () => void;
  readonly onRenameDocument: (docId: string, newTitle: string) => Promise<void>;
  readonly onDeleteDocument: (docId: string) => Promise<void>;
}

export const DocSidebar: React.FC<DocSidebarProps> = ({
  isOpen,
  documents,
  activeDocId,
  dirtyDocId,
  userEmail,
  isCreating,
  onSelectDocument,
  onCreateDocument,
  onRenameDocument,
  onDeleteDocument,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [width, setWidth] = useState(256);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (doc) =>
        doc.title.toLowerCase().includes(q) ||
        doc.rawContent.toLowerCase().includes(q),
    );
  }, [documents, searchQuery]);

  if (!isOpen) {
    return null;
  }

  const startResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const next = Math.min(384, Math.max(200, startWidth + (moveEvent.clientX - startX)));
      setWidth(next);
    };

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const commitRename = async (docId: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      await onRenameDocument(docId, trimmed);
    }
    setEditingId(null);
  };

  return (
    <aside
      style={{ width }}
      className="relative shrink-0 h-full border-r border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark flex flex-col select-none"
    >
      <div className="p-3 space-y-2.5 border-b border-border-light dark:border-border-dark">
        <button
          type="button"
          onClick={onCreateDocument}
          disabled={isCreating}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white transition-colors disabled:opacity-60 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isCreating ? 'Creating...' : 'New Document'}</span>
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-text-secondary-light dark:text-text-secondary-dark absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter documents..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark placeholder:text-text-secondary-light dark:placeholder:text-text-secondary-dark focus:outline-none focus:ring-2 focus:ring-brand-500/50"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-text-secondary-light dark:text-text-secondary-dark">
          Documents ({filteredDocs.length})
        </div>

        {filteredDocs.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-text-secondary-light dark:text-text-secondary-dark">
            {documents.length === 0
              ? 'No documents yet.'
              : 'No documents match your filter.'}
          </div>
        ) : (
          filteredDocs.map((doc) => {
            const isActive = doc.id === activeDocId;
            const isDirty = doc.id === dirtyDocId;
            const isEditing = editingId === doc.id;

            return (
              <div
                key={doc.id}
                className={`group flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg text-sm transition-colors duration-150 ${
                  isActive
                    ? 'bg-brand-500/12 text-brand-600 dark:text-brand-500 font-medium'
                    : 'text-text-primary-light dark:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark'
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1 flex-1 min-w-0">
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          void commitRename(doc.id);
                        } else if (e.key === 'Escape') {
                          setEditingId(null);
                        }
                      }}
                      autoFocus
                      className="flex-1 min-w-0 px-1.5 py-0.5 text-xs rounded bg-canvas-light dark:bg-canvas-dark border border-brand-500 text-text-primary-light dark:text-text-primary-dark focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void commitRename(doc.id)}
                      className="p-1 rounded hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-success"
                      aria-label="Confirm rename"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-1 rounded hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark"
                      aria-label="Cancel rename"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectDocument(doc.id)}
                      className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <FileText className="w-4 h-4 shrink-0 opacity-80" />
                      <span className="truncate text-xs">{doc.title}.md</span>
                      {isDirty && (
                        <span
                          className="w-2 h-2 rounded-full bg-brand-500 shrink-0"
                          title="Unsaved changes"
                        />
                      )}
                    </button>

                    <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(doc.id);
                          setEditingTitle(doc.title);
                        }}
                        className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                        title="Rename"
                        aria-label={`Rename ${doc.title}`}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteDocument(doc.id)}
                        className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-text-secondary-light dark:text-text-secondary-dark hover:text-error cursor-pointer"
                        title="Delete"
                        aria-label={`Delete ${doc.title}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="px-3 py-2.5 border-t border-border-light dark:border-border-dark text-[11px] text-text-secondary-light dark:text-text-secondary-dark truncate">
        Signed in as <span className="font-medium text-text-primary-light dark:text-text-primary-dark">{userEmail}</span>
      </div>

      {/* Resizable handle */}
      <div
        onMouseDown={startResize}
        className="hidden md:block absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-brand-500/40 transition-colors"
        title="Drag to resize sidebar"
      />
    </aside>
  );
};
