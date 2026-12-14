import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  renameDocumentFn,
} from '../server/document.functions';
import type { MarkdownDocumentEntity } from '../shared/db/schema';
import { signOut } from '../lib/auth-client';
import { createStarterMarkdown } from '../lib/markdown';
import { useTheme } from '../lib/use-theme';
import { HeaderNav } from '../components/HeaderNav';
import { DocSidebar } from '../components/DocSidebar';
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
    const documents = await getDocumentsFn();
    return { documents };
  },
  pendingComponent: EditorSkeleton,
  errorComponent: EditorErrorBoundary,
  component: EditorLayout,
});

function EditorLayout() {
  const { user } = Route.useRouteContext();
  const { documents: initialDocuments } = Route.useLoaderData();
  const navigate = useNavigate();
  const params = useParams({ strict: false });
  const activeDocId = typeof params.docId === 'string' ? params.docId : null;

  const { theme, toggleTheme } = useTheme();
  const [documents, setDocuments] = useState<MarkdownDocumentEntity[]>(initialDocuments);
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
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const pushToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const createNewDocument = useCallback(async () => {
    if (!isOnline) {
      pushToast('error', 'Cannot create a new cloud document while offline.');
      return;
    }
    setIsCreating(true);
    try {
      const nextIndex = documents.length + 1;
      const defaultTitle = `untitled-doc-${nextIndex}`;
      const starter = createStarterMarkdown(defaultTitle, user.name);
      const created = await createDocumentFn({
        data: {
          title: defaultTitle,
          rawContent: starter,
        },
      });
      setDocuments((prev) => [created, ...prev]);
      await navigate({ to: '/editor/$docId', params: { docId: created.id } });
    } catch (err: unknown) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Failed to create document.',
      );
    } finally {
      setIsCreating(false);
    }
  }, [documents.length, isOnline, navigate, pushToast, user.name]);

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
        pushToast('success', `Renamed to "${newTitle}.md".`);
      } catch (err: unknown) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Failed to rename document.',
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
        pushToast('success', 'Document deleted.');
        if (activeDocId === docId) {
          await navigate({ to: '/editor' });
        }
      } catch (err: unknown) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Failed to delete document.',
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
      documents,
      theme,
      isOnline,
      isCreating,
      createNewDocument,
      syncDocumentInList,
      setActiveControls,
      pushToast,
    }),
    [
      user,
      documents,
      theme,
      isOnline,
      isCreating,
      createNewDocument,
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
          isOnline={isOnline}
          isSidebarOpen={isSidebarOpen}
          showDocumentControls={activeControls !== null}
          userName={user.name}
          theme={theme}
          onToggleTheme={toggleTheme}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          onManualSave={() => activeControls?.onManualSave()}
          onExportMarkdown={() => activeControls?.onExportMarkdown()}
          onLogout={() => void handleLogout()}
        />

        {!isOnline && (
          <div className="shrink-0 px-4 py-1.5 bg-amber-50 dark:bg-amber-950/50 border-b border-warning/40 text-amber-800 dark:text-amber-300 text-xs flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>
              Offline mode — changes are saved locally to your browser and will sync once
              reconnected.
            </span>
          </div>
        )}

        <div className="flex-1 flex min-h-0 overflow-hidden">
          <DocSidebar
            isOpen={isSidebarOpen}
            documents={documents}
            activeDocId={activeDocId}
            dirtyDocId={dirtyDocId}
            userEmail={user.email}
            isCreating={isCreating}
            onSelectDocument={(id) => {
              void navigate({ to: '/editor/$docId', params: { docId: id } });
            }}
            onCreateDocument={() => void createNewDocument()}
            onRenameDocument={handleRenameDocument}
            onDeleteDocument={handleDeleteDocument}
          />

          <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            <Outlet />
          </main>
        </div>

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    </EditorLayoutProvider>
  );
}

function EditorSkeleton() {
  return (
    <div className="h-screen flex flex-col bg-canvas-light dark:bg-canvas-dark">
      <div className="h-14 border-b border-border-light dark:border-border-dark px-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="w-32 h-5 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </div>
        <div className="w-28 h-7 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
      <div className="flex-1 flex overflow-hidden">
        <div className="w-64 border-r border-border-light dark:border-border-dark p-3 space-y-3 hidden sm:block">
          <div className="h-9 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-7 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="space-y-2 pt-2">
            <div className="h-8 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-8 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-8 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
          </div>
        </div>
        <div className="flex-1 p-6 space-y-4">
          <div className="h-8 w-1/3 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-4 w-2/3 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-64 w-full rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

function EditorErrorBoundary({ error, reset }: ErrorComponentProps) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-canvas-light dark:bg-canvas-dark">
      <div className="max-w-lg w-full rounded-xl border border-error/50 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-6 h-6 shrink-0 mt-0.5 text-error" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Unable to load workspace</h2>
            <p className="text-sm opacity-90">
              {error instanceof Error ? error.message : 'An unexpected error occurred.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={reset}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white transition-colors cursor-pointer"
          >
            Try Again
          </button>
          <Link
            to="/editor"
            className="px-4 py-2 rounded-lg text-sm font-medium border border-border-light dark:border-border-dark bg-canvas-light dark:bg-surface-dark text-text-primary-light dark:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark transition-colors"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
