import React, { useMemo, useState } from 'react';
import {
  Check,
  FileText,
  Globe,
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
  readonly sharedDocIds?: ReadonlySet<string>;
  readonly activeDocId: string | null;
  readonly dirtyDocId: string | null;
  readonly userEmail: string;
  readonly isCreating: boolean;
  readonly onCloseMobile: () => void;
  readonly onSelectDocument: (docId: string) => void;
  readonly onCreateDocument: () => void;
  readonly onRenameDocument: (docId: string, newTitle: string) => Promise<void>;
  readonly onDeleteDocument: (docId: string) => Promise<void>;
}

export const DocSidebar: React.FC<DocSidebarProps> = ({
  isOpen,
  documents,
  sharedDocIds,
  activeDocId,
  dirtyDocId,
  userEmail,
  isCreating,
  onCloseMobile,
  onSelectDocument,
  onCreateDocument,
  onRenameDocument,
  onDeleteDocument,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [width, setWidth] = useState(264);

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
      const next = Math.min(360, Math.max(220, startWidth + (moveEvent.clientX - startX)));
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

  const handleSelect = (docId: string) => {
    onSelectDocument(docId);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      onCloseMobile();
    }
  };

  return (
    <>
      {/* Mobile backdrop */}
      <div
        onClick={onCloseMobile}
        aria-hidden="true"
        className="md:hidden fixed inset-0 top-14 bg-black/30 z-20"
      />

      <aside
        style={{ width }}
        className="fixed md:relative top-14 md:top-0 bottom-0 left-0 z-20 shrink-0 h-[calc(100vh-3.5rem)] md:h-full border-r border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark flex flex-col select-none"
      >
        <div className="p-4 space-y-3 border-b border-border-light dark:border-border-dark">
          <button
            type="button"
            onClick={onCreateDocument}
            disabled={isCreating}
            className="w-full h-9 flex items-center justify-center gap-2 px-3 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] duration-150 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>{isCreating ? 'Creating' : 'New note'}</span>
          </button>

          <div className="relative">
            <Search
              className="w-4 h-4 text-text-muted-light dark:text-text-muted-dark absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              aria-label="Search notes"
              className="w-full h-9 pl-8 pr-8 rounded-lg text-sm bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark placeholder:text-text-muted-light dark:placeholder:text-text-muted-dark focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 transition-colors duration-150"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">
          <div className="flex items-center justify-between px-2 mb-2 text-xs text-text-muted-light dark:text-text-muted-dark">
            <span className="font-medium">Documents</span>
            <span className="font-mono tabular-nums">{filteredDocs.length}</span>
          </div>

          {filteredDocs.length === 0 ? (
            <div className="px-2 py-8 text-center text-xs text-text-muted-light dark:text-text-muted-dark">
              {documents.length === 0 ? 'No notes yet' : 'No matching notes'}
            </div>
          ) : (
            <div className="space-y-1">
              {filteredDocs.map((doc) => {
                const isActive = doc.id === activeDocId;
                const isDirty = doc.id === dirtyDocId;
                const isEditing = editingId === doc.id;
                const isConfirmingDelete = confirmDeleteId === doc.id;

                return (
                  <div
                    key={doc.id}
                    className={`group h-9 flex items-center justify-between gap-2 px-2 rounded-lg text-sm transition-colors duration-150 ${
                      isActive
                        ? 'bg-surface-muted-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark font-medium'
                        : 'text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light/60 dark:hover:bg-surface-muted-dark/60 hover:text-text-primary-light dark:hover:text-text-primary-dark'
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
                          className="flex-1 min-w-0 h-7 px-2 text-xs rounded-md bg-canvas-light dark:bg-canvas-dark border border-brand-500 text-text-primary-light dark:text-text-primary-dark focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void commitRename(doc.id)}
                          className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-success cursor-pointer"
                          aria-label="Save name"
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark cursor-pointer"
                          aria-label="Cancel rename"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    ) : isConfirmingDelete ? (
                      <div className="flex items-center justify-between gap-2 flex-1 min-w-0 text-xs">
                        <span className="text-error font-medium truncate">Delete note?</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onDeleteDocument(doc.id);
                            }}
                            className="px-2 py-0.5 rounded bg-error text-white font-medium hover:opacity-90 cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-0.5 rounded text-text-secondary-light dark:text-text-secondary-dark hover:bg-canvas-light dark:hover:bg-canvas-dark cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSelect(doc.id)}
                          className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <FileText
                            className={`w-4 h-4 shrink-0 ${
                              isActive
                                ? 'text-brand-500 dark:text-accent-soft'
                                : 'text-text-muted-light dark:text-text-muted-dark'
                            }`}
                            strokeWidth={1.5}
                          />
                          <span className="truncate">{doc.title}</span>
                          {sharedDocIds?.has(doc.id) && (
                            <Globe
                              className="w-3.5 h-3.5 text-success shrink-0"
                              aria-label="Publicly shared"
                            />
                          )}
                          {isDirty && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-brand-500 dark:bg-accent-soft shrink-0"
                              title="Unsaved changes"
                            />
                          )}
                        </button>

                        <div className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setEditingId(doc.id);
                              setEditingTitle(doc.title);
                            }}
                            className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                            title="Rename"
                            aria-label={`Rename ${doc.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setConfirmDeleteId(doc.id);
                            }}
                            className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-text-muted-light dark:text-text-muted-dark hover:text-error cursor-pointer"
                            title="Delete"
                            aria-label={`Delete ${doc.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-border-light dark:border-border-dark text-xs text-text-muted-light dark:text-text-muted-dark truncate">
          {userEmail}
        </div>

        {/* Resizable handle */}
        <div
          onMouseDown={startResize}
          className="hidden md:block absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-brand-500/40 transition-colors duration-150"
          title="Drag to resize"
        />
      </aside>
    </>
  );
};
