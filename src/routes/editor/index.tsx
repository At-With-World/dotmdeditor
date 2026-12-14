import React, { useEffect, useMemo, useReducer, useState } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import {
  ChevronRight,
  FileText,
  Folder,
  FolderPlus,
  Home,
  Plus,
  Upload,
} from 'lucide-react';
import { useEditorLayout } from '../../components/EditorLayoutContext';
import { buildFolderTree, getFolderPath } from '../../domain/services/folder-tree';
import {
  countWords,
  extractPlainExcerpt,
  formatRelativeTime,
} from '../../domain/services/markdown';
import {
  folderCreationReducer,
  INITIAL_FOLDER_CREATION_STATE,
} from '../../domain/state-machines/folder-creation.machine';

export const Route = createFileRoute('/editor/')({
  component: EditorDashboardPage,
});

function EditorDashboardPage() {
  const {
    folders,
    documents,
    isCreating,
    createNewDocument,
    createNewFolder,
    openImportModal,
    setActiveControls,
  } = useEditorLayout();

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [folderCreation, dispatchFolderCreation] = useReducer(
    folderCreationReducer,
    INITIAL_FOLDER_CREATION_STATE,
  );

  useEffect(() => {
    setActiveControls(null);
  }, [setActiveControls]);

  useEffect(() => {
    if (currentFolderId && !folders.some((f) => f.id === currentFolderId)) {
      setCurrentFolderId(null);
    }
  }, [currentFolderId, folders]);

  const breadcrumbs = useMemo(
    () => getFolderPath(currentFolderId, folders),
    [currentFolderId, folders],
  );

  const { rootFolders } = useMemo(
    () => buildFolderTree(folders, documents),
    [folders, documents],
  );

  const docCountByFolder = useMemo(() => {
    const map = new Map<string, number>();
    const walk = (nodes: typeof rootFolders) => {
      for (const node of nodes) {
        map.set(node.folder.id, node.totalDocCount);
        walk(node.children);
      }
    };
    walk(rootFolders);
    return map;
  }, [rootFolders]);

  const visibleFolders = useMemo(
    () =>
      folders
        .filter((f) => (f.parentId ?? null) === currentFolderId)
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
        ),
    [folders, currentFolderId],
  );

  const visibleDocuments = useMemo(
    () => documents.filter((doc) => (doc.folderId ?? null) === currentFolderId),
    [documents, currentFolderId],
  );

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (folderCreation.status !== 'open') return;
    const trimmed = folderCreation.name.trim();
    if (!trimmed) return;

    dispatchFolderCreation({ type: 'SUBMIT_START' });
    const created = await createNewFolder(trimmed, currentFolderId);
    if (created) {
      dispatchFolderCreation({ type: 'SUBMIT_SUCCESS' });
    } else {
      dispatchFolderCreation({ type: 'SUBMIT_FAILURE' });
    }
  };

  if (documents.length === 0 && folders.length === 0) {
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
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void createNewDocument(null)}
              disabled={isCreating}
              className="h-10 inline-flex items-center justify-center gap-2 px-5 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] duration-150 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>{isCreating ? 'Creating' : 'Create your first note'}</span>
            </button>
            <button
              type="button"
              onClick={() => openImportModal(null)}
              className="h-10 inline-flex items-center justify-center gap-2 px-4 rounded-lg text-sm font-medium border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark transition-colors duration-150 cursor-pointer"
            >
              <Upload className="w-4 h-4" strokeWidth={1.5} />
              <span>Import .md / .zip</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 sm:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-border-light dark:border-border-dark pb-6">
          <div className="space-y-1">
            <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-text-primary-light dark:text-text-primary-dark">
              Documents
            </h1>
            <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark">
              Organize your notes into nested folders or pick a page to continue writing.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openImportModal(currentFolderId)}
              className="h-9 inline-flex items-center justify-center gap-2 px-3.5 rounded-lg text-sm font-medium border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark transition-colors duration-150 cursor-pointer"
            >
              <Upload className="w-4 h-4" strokeWidth={1.5} />
              <span>Import</span>
            </button>
            <button
              type="button"
              onClick={() => dispatchFolderCreation({ type: 'TOGGLE' })}
              className="h-9 inline-flex items-center justify-center gap-2 px-3.5 rounded-lg text-sm font-medium border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark transition-colors duration-150 cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" strokeWidth={1.5} />
              <span>New folder</span>
            </button>
            <button
              type="button"
              onClick={() => void createNewDocument(currentFolderId)}
              disabled={isCreating}
              className="h-9 inline-flex items-center justify-center gap-2 px-4 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] duration-150 shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>{isCreating ? 'Creating' : 'New note'}</span>
            </button>
          </div>
        </div>

        {/* Folder breadcrumbs */}
        <nav
          aria-label="Folder breadcrumbs"
          className="flex items-center flex-wrap gap-1 text-xs text-text-secondary-light dark:text-text-secondary-dark"
        >
          <button
            type="button"
            onClick={() => setCurrentFolderId(null)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              currentFolderId === null
                ? 'bg-surface-muted-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark font-medium'
                : 'hover:bg-surface-muted-light/60 dark:hover:bg-surface-muted-dark/60'
            }`}
          >
            <Home className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Root</span>
          </button>
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.id}>
                <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" strokeWidth={1.5} />
                <button
                  type="button"
                  onClick={() => setCurrentFolderId(crumb.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    isLast
                      ? 'bg-surface-muted-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark font-medium'
                      : 'hover:bg-surface-muted-light/60 dark:hover:bg-surface-muted-dark/60'
                  }`}
                >
                  <Folder
                    className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400"
                    strokeWidth={1.5}
                  />
                  <span>{crumb.name}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        {/* Inline new folder bar */}
        {folderCreation.status !== 'closed' && (
          <form
            onSubmit={(e) => void handleCreateFolderSubmit(e)}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-brand-500/50 bg-surface-light dark:bg-surface-dark"
          >
            <Folder
              className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={folderCreation.name}
              disabled={folderCreation.status === 'submitting'}
              onChange={(e) =>
                dispatchFolderCreation({ type: 'CHANGE_NAME', name: e.target.value })
              }
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  dispatchFolderCreation({ type: 'CANCEL' });
                }
              }}
              placeholder={currentFolderId ? 'Subfolder name...' : 'Folder name...'}
              autoFocus
              className="flex-1 min-w-0 bg-transparent text-sm text-text-primary-light dark:text-text-primary-dark placeholder:text-text-muted-light dark:placeholder:text-text-muted-dark focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={folderCreation.status === 'submitting'}
              className="h-8 px-3 rounded-lg text-xs font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
            >
              {folderCreation.status === 'submitting' ? 'Creating' : 'Create'}
            </button>
            <button
              type="button"
              disabled={folderCreation.status === 'submitting'}
              onClick={() => dispatchFolderCreation({ type: 'CANCEL' })}
              className="h-8 px-3 rounded-lg text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Folders section */}
        {visibleFolders.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-wider text-text-muted-light dark:text-text-muted-dark">
              Folders ({visibleFolders.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleFolders.map((folder) => {
                const count = docCountByFolder.get(folder.id) ?? 0;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setCurrentFolderId(folder.id)}
                    className="group rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark px-4 py-3.5 hover:border-text-muted-light/60 dark:hover:border-text-muted-dark/60 hover:-translate-y-0.5 transition-[border-color,transform] duration-150 flex items-center justify-between gap-3 text-left shadow-[0_1px_2px_rgba(28,25,22,0.04)] dark:shadow-none cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Folder
                        className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0"
                        strokeWidth={1.5}
                      />
                      <span className="font-medium text-sm text-text-primary-light dark:text-text-primary-dark group-hover:text-brand-500 dark:group-hover:text-accent-soft transition-colors truncate">
                        {folder.name}
                      </span>
                    </div>
                    <span className="text-xs text-text-muted-light dark:text-text-muted-dark tabular-nums shrink-0">
                      {count} {count === 1 ? 'note' : 'notes'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Documents section */}
        <div className="space-y-3">
          {visibleFolders.length > 0 && (
            <h2 className="text-xs font-medium uppercase tracking-wider text-text-muted-light dark:text-text-muted-dark">
              Notes ({visibleDocuments.length})
            </h2>
          )}

          {visibleDocuments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border-light dark:border-border-dark p-10 text-center text-sm text-text-muted-light dark:text-text-muted-dark">
              {visibleFolders.length > 0
                ? 'No notes directly in this folder. Open a subfolder or create a new note here.'
                : 'This folder is empty. Create a new note or subfolder to get started.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleDocuments.map((doc) => {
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
          )}
        </div>
      </div>
    </div>
  );
}
