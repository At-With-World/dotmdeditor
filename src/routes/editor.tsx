import React, { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
  useNavigate,
  useParams,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import { AlertCircle, WifiOff } from 'lucide-react';
import {
  createDocumentFn,
  deleteDocumentFn,
  getDocumentsFn,
  getSessionFn,
  moveDocumentFn,
  renameDocumentFn,
} from '../server/document.functions';
import {
  createFolderFn,
  deleteFolderFn,
  getFoldersFn,
  moveFolderFn,
  renameFolderFn,
} from '../server/folder.functions';
import { getSharedDocumentIdsFn } from '../server/share.functions';
import type { MarkdownDocument } from '../domain/entities/document';
import type { Folder } from '../domain/entities/folder';
import { createStarterMarkdown } from '../domain/services/markdown';
import type { GuideCategoryId } from '../domain/services/markdown-guide';
import {
  INITIAL_HELP_MODAL_STATE,
  helpModalReducer,
} from '../domain/state-machines/help-modal.machine';
import { signOut } from '../lib/auth-client';
import { useTheme } from '../lib/use-theme';
import { HeaderNav } from '../components/HeaderNav';
import { DocSidebar } from '../components/DocSidebar';
import { HelpModal } from '../components/HelpModal';
import { ImportModal, type ImportCompleteSummary } from '../components/ImportModal';
import { McpConnectModal } from '../components/McpConnectModal';
import { ShareModal } from '../components/ShareModal';
import { ToastContainer, type ToastMessage } from '../components/Toast';
import {
  EditorLayoutProvider,
  type ActiveDocumentControls,
} from '../components/EditorLayoutContext';

export const Route = createFileRoute('/editor')({
  beforeLoad: async () => {
    const user = await getSessionFn();
    if (!user) {
      throw redirect({ to: '/login' });
    }
    return { user };
  },
  loader: async () => {
    const [documents, folders, sharedDocIds] = await Promise.all([
      getDocumentsFn(),
      getFoldersFn(),
      getSharedDocumentIdsFn(),
    ]);
    return { documents, folders, sharedDocIds };
  },
  pendingComponent: EditorSkeleton,
  errorComponent: EditorErrorBoundary,
  component: EditorLayout,
});

function EditorLayout() {
  const { user } = Route.useRouteContext();
  const {
    documents: initialDocuments,
    folders: initialFolders,
    sharedDocIds: initialSharedDocIds,
  } = Route.useLoaderData();
  const navigate = useNavigate();
  const params = useParams({ strict: false });
  const activeDocId = typeof params.docId === 'string' ? params.docId : null;

  const { theme, toggleTheme } = useTheme();
  const [documents, setDocuments] = useState<MarkdownDocument[]>(initialDocuments);
  const [folders, setFolders] = useState<Folder[]>(initialFolders);
  const [sharedDocIds, setSharedDocIds] = useState<Set<string>>(
    () => new Set(initialSharedDocIds),
  );
  const [shareModalTarget, setShareModalTarget] = useState<{
    readonly docId: string;
    readonly docTitle: string;
  } | null>(null);
  const [importModalState, setImportModalState] = useState<{
    readonly isOpen: boolean;
    readonly folderId: string | null;
  }>({ isOpen: false, folderId: null });
  const [isMcpModalOpen, setIsMcpModalOpen] = useState(false);
  const [helpModalState, dispatchHelpModal] = useReducer(
    helpModalReducer,
    INITIAL_HELP_MODAL_STATE,
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isOnline, setIsOnline] = useState(
    typeof window !== 'undefined' ? window.navigator.onLine : true,
  );
  const [isCreating, setIsCreating] = useState(false);
  const [activeControls, setActiveControls] =
    useState<ActiveDocumentControls | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    setDocuments(initialDocuments);
  }, [initialDocuments]);

  useEffect(() => {
    setFolders(initialFolders);
  }, [initialFolders]);

  useEffect(() => {
    setSharedDocIds(new Set(initialSharedDocIds));
  }, [initialSharedDocIds]);

  // Collapse sidebar by default on small screens so the editor stays readable
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Global keyboard shortcuts: Cmd/Ctrl+S to save, Cmd/Ctrl+\ to toggle sidebar, Cmd/Ctrl+/ to toggle guide
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;

      if (event.key.toLowerCase() === 's' && activeControls) {
        event.preventDefault();
        activeControls.onManualSave();
      } else if (event.key === '\\') {
        event.preventDefault();
        setIsSidebarOpen((prev) => !prev);
      } else if (event.key === '/') {
        event.preventDefault();
        dispatchHelpModal({ type: 'TOGGLE' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeControls]);

  const pushToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const createNewDocument = useCallback(
    async (folderId: string | null = null) => {
      if (!isOnline) {
        pushToast('error', "You're offline. Reconnect to create a note.");
        return;
      }
      setIsCreating(true);
      try {
        const nextIndex = documents.length + 1;
        const defaultTitle =
          documents.length === 0 ? 'Welcome note' : `Untitled note ${nextIndex}`;
        const starter = createStarterMarkdown(defaultTitle, user.name);
        const created = await createDocumentFn({
          data: {
            folderId,
            title: defaultTitle,
            rawContent: starter,
          },
        });
        setDocuments((prev) => [created, ...prev]);
        await navigate({ to: '/editor/$docId', params: { docId: created.id } });
      } catch (err: unknown) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Could not create the note.',
        );
      } finally {
        setIsCreating(false);
      }
    },
    [documents.length, isOnline, navigate, pushToast, user.name],
  );

  const handleMoveDocument = useCallback(
    async (docId: string, folderId: string | null) => {
      if (!isOnline) {
        pushToast('error', "You're offline. Reconnect to move notes.");
        return;
      }
      try {
        const res = await moveDocumentFn({ data: { id: docId, folderId } });
        setDocuments((prev) =>
          prev.map((doc) =>
            doc.id === docId
              ? { ...doc, folderId, updatedAt: res.updatedAt }
              : doc,
          ),
        );
        const targetName = folderId
          ? folders.find((f) => f.id === folderId)?.name ?? 'folder'
          : null;
        pushToast(
          'success',
          targetName ? `Moved note to "${targetName}"` : 'Moved note to top level',
        );
      } catch (err: unknown) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Could not move the note.',
        );
      }
    },
    [folders, isOnline, pushToast],
  );

  const createNewFolder = useCallback(
    async (name: string, parentId: string | null = null): Promise<Folder | null> => {
      if (!isOnline) {
        pushToast('error', "You're offline. Reconnect to create a folder.");
        return null;
      }
      try {
        const created = await createFolderFn({
          data: { name, parentId },
        });
        setFolders((prev) =>
          [...prev, created].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
          ),
        );
        pushToast('success', `Created folder "${created.name}"`);
        return created;
      } catch (err: unknown) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Could not create the folder.',
        );
        return null;
      }
    },
    [isOnline, pushToast],
  );

  const handleRenameFolder = useCallback(
    async (folderId: string, newName: string) => {
      if (!isOnline) {
        pushToast('error', "You're offline. Reconnect to rename folders.");
        return;
      }
      try {
        const res = await renameFolderFn({ data: { id: folderId, name: newName } });
        setFolders((prev) =>
          prev
            .map((f) =>
              f.id === folderId
                ? { ...f, name: newName, updatedAt: res.updatedAt }
                : f,
            )
            .sort((a, b) =>
              a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
            ),
        );
        pushToast('success', `Renamed folder to "${newName}"`);
      } catch (err: unknown) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Could not rename the folder.',
        );
      }
    },
    [isOnline, pushToast],
  );

  const handleMoveFolder = useCallback(
    async (folderId: string, parentId: string | null) => {
      if (!isOnline) {
        pushToast('error', "You're offline. Reconnect to move folders.");
        return;
      }
      try {
        const res = await moveFolderFn({ data: { id: folderId, parentId } });
        setFolders((prev) =>
          prev.map((f) =>
            f.id === folderId
              ? { ...f, parentId, updatedAt: res.updatedAt }
              : f,
          ),
        );
        const targetName = parentId
          ? folders.find((f) => f.id === parentId)?.name ?? 'folder'
          : null;
        pushToast(
          'success',
          targetName ? `Moved folder to "${targetName}"` : 'Moved folder to top level',
        );
      } catch (err: unknown) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Could not move the folder.',
        );
      }
    },
    [folders, isOnline, pushToast],
  );

  const handleDeleteFolder = useCallback(
    async (folderId: string) => {
      if (!isOnline) {
        pushToast('error', "You're offline. Reconnect to delete folders.");
        return;
      }
      try {
        const res = await deleteFolderFn({ data: { id: folderId } });
        const fallbackParent = res.movedToParentId ?? null;
        setFolders((prev) =>
          prev
            .filter((f) => f.id !== folderId)
            .map((f) =>
              f.parentId === folderId ? { ...f, parentId: fallbackParent } : f,
            ),
        );
        setDocuments((prev) =>
          prev.map((doc) =>
            doc.folderId === folderId ? { ...doc, folderId: fallbackParent } : doc,
          ),
        );
        pushToast('success', 'Folder deleted');
      } catch (err: unknown) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Could not delete the folder.',
        );
      }
    },
    [isOnline, pushToast],
  );

  const handleRenameDocument = useCallback(
    async (docId: string, newTitle: string) => {
      try {
        const res = await renameDocumentFn({ data: { id: docId, title: newTitle } });
        setDocuments((prev) =>
          prev.map((doc) =>
            doc.id === docId
              ? { ...doc, title: newTitle, updatedAt: res.updatedAt }
              : doc,
          ),
        );
        if (activeControls?.docId === docId) {
          activeControls.onTitleChange(newTitle);
        }
        pushToast('success', `Renamed to "${newTitle}"`);
      } catch (err: unknown) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Could not rename the note.',
        );
      }
    },
    [activeControls, pushToast],
  );

  const handleDeleteDocument = useCallback(
    async (docId: string) => {
      try {
        await deleteDocumentFn({ data: { id: docId } });
        setDocuments((prev) => prev.filter((doc) => doc.id !== docId));
        pushToast('success', 'Note deleted');
        if (activeDocId === docId) {
          await navigate({ to: '/editor' });
        }
      } catch (err: unknown) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Could not delete the note.',
        );
      }
    },
    [activeDocId, navigate, pushToast],
  );

  const syncDocumentInList = useCallback(
    (updated: {
      readonly id: string;
      readonly title: string;
      readonly rawContent: string;
      readonly updatedAt: string;
    }) => {
      setDocuments((prev) =>
        prev
          .map((doc) =>
            doc.id === updated.id
              ? {
                  ...doc,
                  title: updated.title,
                  rawContent: updated.rawContent,
                  updatedAt: updated.updatedAt,
                }
              : doc,
          )
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      );
    },
    [],
  );

  const openShareModal = useCallback((docId: string, docTitle: string) => {
    setShareModalTarget({ docId, docTitle });
  }, []);

  const closeShareModal = useCallback(() => {
    setShareModalTarget(null);
  }, []);

  const openImportModal = useCallback((folderId: string | null = null) => {
    setImportModalState({ isOpen: true, folderId });
  }, []);

  const closeImportModal = useCallback(() => {
    setImportModalState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const openHelpModal = useCallback((category?: GuideCategoryId) => {
    dispatchHelpModal({ type: 'OPEN', category });
  }, []);

  const handleImportSuccess = useCallback(
    (result: ImportCompleteSummary) => {
      if (result.createdFolders.length > 0) {
        setFolders((prev) =>
          [...prev, ...result.createdFolders].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
          ),
        );
      }
      if (result.createdDocuments.length > 0) {
        setDocuments((prev) => [...result.createdDocuments, ...prev]);
      }

      const parts: string[] = [];
      if (result.createdDocuments.length > 0) {
        parts.push(
          `${result.createdDocuments.length} ${result.createdDocuments.length === 1 ? 'note' : 'notes'}`,
        );
      }
      if (result.createdFolders.length > 0) {
        parts.push(
          `${result.createdFolders.length} ${result.createdFolders.length === 1 ? 'folder' : 'folders'}`,
        );
      }
      if (result.uploadedAssetCount > 0) {
        parts.push(
          `${result.uploadedAssetCount} ${result.uploadedAssetCount === 1 ? 'image' : 'images'}`,
        );
      }

      if (parts.length === 0 && result.skippedDuplicateDocumentCount > 0) {
        pushToast(
          'success',
          `All ${result.skippedDuplicateDocumentCount} ${result.skippedDuplicateDocumentCount === 1 ? 'note was' : 'notes were'} already imported (no duplicates created).`,
        );
      } else {
        const dupSuffix =
          result.skippedDuplicateDocumentCount > 0
            ? ` (${result.skippedDuplicateDocumentCount} ${result.skippedDuplicateDocumentCount === 1 ? 'duplicate' : 'duplicates'} skipped)`
            : '';
        pushToast('success', `Imported ${parts.join(', ')}${dupSuffix}`);
      }

      const singleDoc = result.createdDocuments[0];
      if (
        singleDoc &&
        result.createdDocuments.length === 1 &&
        result.createdFolders.length === 0
      ) {
        void navigate({
          to: '/editor/$docId',
          params: { docId: singleDoc.id },
        });
      }
    },
    [navigate, pushToast],
  );

  const handleShareStateChange = useCallback(
    (docId: string, isShared: boolean) => {
      setSharedDocIds((prev) => {
        const alreadyShared = prev.has(docId);
        if (alreadyShared === isShared) {
          return prev;
        }
        const next = new Set(prev);
        if (isShared) {
          next.add(docId);
        } else {
          next.delete(docId);
        }
        return next;
      });
    },
    [],
  );

  const handleLogout = useCallback(async () => {
    try {
      await signOut();
    } finally {
      await navigate({ to: '/login' });
    }
  }, [navigate]);

  const contextValue = useMemo(
    () => ({
      user,
      folders,
      documents,
      sharedDocIds,
      theme,
      isOnline,
      isCreating,
      createNewDocument,
      createNewFolder,
      openImportModal,
      openShareModal,
      openHelpModal,
      syncDocumentInList,
      setActiveControls,
      pushToast,
    }),
    [
      user,
      folders,
      documents,
      sharedDocIds,
      theme,
      isOnline,
      isCreating,
      createNewDocument,
      createNewFolder,
      openImportModal,
      openShareModal,
      openHelpModal,
      syncDocumentInList,
      pushToast,
    ],
  );

  const dirtyDocId =
    activeControls && !activeControls.isSynced ? activeControls.docId : null;

  return (
    <EditorLayoutProvider value={contextValue}>
      <div className="h-screen flex flex-col bg-canvas-light dark:bg-canvas-dark text-text-primary-light dark:text-text-primary-dark overflow-hidden">
        <HeaderNav
          title={activeControls?.title ?? ''}
          onTitleChange={(next) => activeControls?.onTitleChange(next)}
          isSynced={activeControls?.isSynced ?? true}
          isSaving={activeControls?.isSaving ?? false}
          isShared={activeControls?.isShared ?? false}
          isExportingPdf={activeControls?.isExportingPdf ?? false}
          isOnline={isOnline}
          isSidebarOpen={isSidebarOpen}
          showDocumentControls={activeControls !== null}
          userName={user.name}
          theme={theme}
          onToggleTheme={toggleTheme}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          onManualSave={() => activeControls?.onManualSave()}
          onExportMarkdown={() => activeControls?.onExportMarkdown()}
          onExportPdf={() => activeControls?.onExportPdf()}
          onOpenShare={() => activeControls?.onOpenShare()}
          onOpenMcp={() => setIsMcpModalOpen(true)}
          onOpenHelp={() => openHelpModal()}
          onLogout={() => void handleLogout()}
        />

        {!isOnline && (
          <div className="shrink-0 px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-warning/30 text-amber-800 dark:text-amber-300 text-xs flex items-center justify-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>
              You're offline. Edits are saved on this device and will sync when you reconnect.
            </span>
          </div>
        )}

        <div className="relative flex-1 flex min-h-0 overflow-hidden">
          <DocSidebar
            isOpen={isSidebarOpen}
            folders={folders}
            documents={documents}
            sharedDocIds={sharedDocIds}
            activeDocId={activeDocId}
            dirtyDocId={dirtyDocId}
            userEmail={user.email}
            isCreating={isCreating}
            onCloseMobile={() => setIsSidebarOpen(false)}
            onSelectDocument={(id) => {
              void navigate({ to: '/editor/$docId', params: { docId: id } });
            }}
            onCreateDocument={(folderId) => void createNewDocument(folderId ?? null)}
            onOpenImport={(folderId) => openImportModal(folderId ?? null)}
            onRenameDocument={handleRenameDocument}
            onDeleteDocument={handleDeleteDocument}
            onMoveDocument={handleMoveDocument}
            onCreateFolder={createNewFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
            onMoveFolder={handleMoveFolder}
          />

          <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            <Outlet />
          </main>
        </div>

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />

        {shareModalTarget && (
          <ShareModal
            isOpen={true}
            documentId={shareModalTarget.docId}
            documentTitle={shareModalTarget.docTitle}
            isOnline={isOnline}
            onClose={closeShareModal}
            onShareStateChange={handleShareStateChange}
            onToast={pushToast}
          />
        )}

        <ImportModal
          isOpen={importModalState.isOpen}
          folders={folders}
          initialFolderId={importModalState.folderId}
          isOnline={isOnline}
          onClose={closeImportModal}
          onImportSuccess={handleImportSuccess}
        />

        <McpConnectModal
          isOpen={isMcpModalOpen}
          isOnline={isOnline}
          onClose={() => setIsMcpModalOpen(false)}
          onToast={pushToast}
        />

        <HelpModal
          state={helpModalState}
          dispatch={dispatchHelpModal}
          theme={theme}
          canInsert={Boolean(activeControls?.onInsertSnippet)}
          onInsertSnippet={activeControls?.onInsertSnippet}
        />
      </div>
    </EditorLayoutProvider>
  );
}

function EditorSkeleton() {
  return (
    <div className="h-screen flex flex-col bg-canvas-light dark:bg-canvas-dark">
      <div className="h-14 border-b border-border-light dark:border-border-dark px-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-surface-muted-light dark:bg-surface-muted-dark" />
          <div className="w-28 h-5 rounded-md bg-surface-muted-light dark:bg-surface-muted-dark" />
        </div>
        <div className="w-24 h-8 rounded-lg bg-surface-muted-light dark:bg-surface-muted-dark" />
      </div>
      <div className="flex-1 flex overflow-hidden">
        <div className="w-64 border-r border-border-light dark:border-border-dark p-4 space-y-3 hidden md:block">
          <div className="h-9 rounded-lg bg-surface-muted-light dark:bg-surface-muted-dark" />
          <div className="h-8 rounded-lg bg-surface-muted-light dark:bg-surface-muted-dark" />
          <div className="space-y-2 pt-4">
            <div className="h-8 rounded-lg bg-surface-muted-light dark:bg-surface-muted-dark" />
            <div className="h-8 rounded-lg bg-surface-muted-light dark:bg-surface-muted-dark" />
            <div className="h-8 rounded-lg bg-surface-muted-light dark:bg-surface-muted-dark" />
          </div>
        </div>
        <div className="flex-1 p-8 space-y-4">
          <div className="h-8 w-48 rounded-lg bg-surface-muted-light dark:bg-surface-muted-dark" />
          <div className="h-4 w-80 rounded-lg bg-surface-muted-light dark:bg-surface-muted-dark" />
          <div className="h-56 w-full max-w-3xl rounded-2xl bg-surface-muted-light dark:bg-surface-muted-dark" />
        </div>
      </div>
    </div>
  );
}

function EditorErrorBoundary({ error, reset }: ErrorComponentProps) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-canvas-light dark:bg-canvas-dark">
      <div className="max-w-md w-full rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark p-6 space-y-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-error" strokeWidth={1.5} />
          <div className="space-y-1">
            <h2 className="text-base font-medium text-text-primary-light dark:text-text-primary-dark">
              Could not open your notes
            </h2>
            <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark">
              {error instanceof Error ? error.message : 'Something went wrong while loading.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={reset}
            className="h-9 px-4 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 transition-opacity cursor-pointer"
          >
            Try again
          </button>
          <Link
            to="/editor"
            className="h-9 px-4 inline-flex items-center rounded-lg text-sm font-medium border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark transition-colors"
          >
            Back to notes
          </Link>
        </div>
      </div>
    </div>
  );
}
