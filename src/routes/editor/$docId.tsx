import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { FileQuestion } from 'lucide-react';
import {
  getDocumentByIdFn,
  saveDocumentFn,
} from '../../server/document.functions';
import type { CursorPosition, ViewMode } from '../../shared/types';
import { countWords, downloadMarkdownFile } from '../../lib/markdown';
import {
  clearLocalDraft,
  loadLocalDraft,
  saveLocalDraft,
} from '../../lib/local-drafts';
import { EditorWorkspace } from '../../components/EditorWorkspace';
import { StatusBar } from '../../components/StatusBar';
import { useEditorLayout } from '../../components/EditorLayoutContext';

export const Route = createFileRoute('/editor/$docId')({
  loader: async ({ params }) => {
    const document = await getDocumentByIdFn({ data: { id: params.docId } });
    return { document };
  },
  component: EditorDocumentRoute,
});

function EditorDocumentRoute() {
  const { docId } = Route.useParams();
  const { document: serverDoc } = Route.useLoaderData();
  const {
    theme,
    isOnline,
    sharedDocIds,
    openShareModal,
    syncDocumentInList,
    setActiveControls,
    pushToast,
  } = useEditorLayout();

  const [title, setTitle] = useState(serverDoc?.title ?? '');
  const [rawContent, setRawContent] = useState(serverDoc?.rawContent ?? '');
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [cursor, setCursor] = useState<CursorPosition>({ line: 1, ch: 1 });
  const [isSynced, setIsSynced] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const hasHydratedDocRef = useRef(false);
  const lastSavedRef = useRef<{ title: string; rawContent: string }>({
    title: serverDoc?.title ?? '',
    rawContent: serverDoc?.rawContent ?? '',
  });

  // Sync state when switching documents
  useEffect(() => {
    hasHydratedDocRef.current = false;
    if (!serverDoc) return;

    const draft = loadLocalDraft(docId);
    if (draft && draft.updatedAt > serverDoc.updatedAt) {
      setTitle(draft.title);
      setRawContent(draft.rawContent);
      setIsSynced(false);
      lastSavedRef.current = {
        title: serverDoc.title,
        rawContent: serverDoc.rawContent,
      };
    } else {
      setTitle(serverDoc.title);
      setRawContent(serverDoc.rawContent);
      setIsSynced(true);
      lastSavedRef.current = {
        title: serverDoc.title,
        rawContent: serverDoc.rawContent,
      };
    }
    setCursor({ line: 1, ch: 1 });
    hasHydratedDocRef.current = true;
  }, [docId, serverDoc]);

  const persistDocument = useCallback(
    async (
      nextTitle: string,
      nextContent: string,
      showToastOnSuccess: boolean,
    ) => {
      if (!serverDoc) return;

      const now = new Date().toISOString();
      saveLocalDraft({
        id: docId,
        title: nextTitle,
        rawContent: nextContent,
        updatedAt: now,
      });

      if (!isOnline) {
        setIsSynced(false);
        return;
      }

      setIsSaving(true);
      try {
        const cleanTitle = nextTitle.trim() || 'Untitled note';
        const result = await saveDocumentFn({
          data: {
            id: docId,
            title: cleanTitle,
            rawContent: nextContent,
          },
        });
        clearLocalDraft(docId);
        lastSavedRef.current = { title: nextTitle, rawContent: nextContent };
        setIsSynced(true);
        syncDocumentInList({
          id: docId,
          title: cleanTitle,
          rawContent: nextContent,
          updatedAt: result.updatedAt,
        });
        if (showToastOnSuccess) {
          pushToast('success', 'Saved');
        }
      } catch (err: unknown) {
        setIsSynced(false);
        pushToast(
          'error',
          err instanceof Error
            ? `Could not save online right now: ${err.message}`
            : 'Could not save online right now. Your changes are kept on this device.',
        );
      } finally {
        setIsSaving(false);
      }
    },
    [docId, isOnline, pushToast, serverDoc, syncDocumentInList],
  );

  // Debounced auto-save
  useEffect(() => {
    if (!hasHydratedDocRef.current || !serverDoc) return;
    if (
      title === lastSavedRef.current.title &&
      rawContent === lastSavedRef.current.rawContent
    ) {
      return;
    }

    setIsSynced(false);
    const timer = window.setTimeout(() => {
      void persistDocument(title, rawContent, false);
    }, 900);

    return () => window.clearTimeout(timer);
  }, [title, rawContent, persistDocument, serverDoc]);

  // Auto-sync pending local draft when connection returns
  useEffect(() => {
    if (isOnline && !isSynced && hasHydratedDocRef.current && serverDoc) {
      void persistDocument(title, rawContent, false);
    }
  }, [isOnline, isSynced, persistDocument, rawContent, serverDoc, title]);

  const handleManualSave = useCallback(() => {
    void persistDocument(title, rawContent, true);
  }, [persistDocument, rawContent, title]);

  const handleExportMarkdown = useCallback(() => {
    downloadMarkdownFile(title, rawContent);
    pushToast('success', 'Note downloaded');
  }, [pushToast, rawContent, title]);

  const isShared = sharedDocIds.has(docId);

  const handleOpenShare = useCallback(() => {
    openShareModal(docId, title.trim() || 'Untitled Document');
  }, [docId, openShareModal, title]);

  // Register document controls in shared HeaderNav
  useEffect(() => {
    if (!serverDoc) {
      setActiveControls(null);
      return;
    }

    setActiveControls({
      docId,
      title,
      isSynced,
      isSaving,
      isShared,
      onTitleChange: setTitle,
      onManualSave: handleManualSave,
      onExportMarkdown: handleExportMarkdown,
      onOpenShare: handleOpenShare,
    });

    return () => {
      setActiveControls(null);
    };
  }, [
    docId,
    handleExportMarkdown,
    handleManualSave,
    handleOpenShare,
    isSaving,
    isShared,
    isSynced,
    serverDoc,
    setActiveControls,
    title,
  ]);

  const wordCount = useMemo(() => countWords(rawContent), [rawContent]);

  if (!serverDoc) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark p-6 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-xl bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark flex items-center justify-center">
            <FileQuestion className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div className="space-y-1">
            <h2 className="font-serif text-xl font-medium text-text-primary-light dark:text-text-primary-dark">
              Note not found
            </h2>
            <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark">
              This note may have been removed or you may not have access to it.
            </p>
          </div>
          <Link
            to="/editor"
            className="inline-flex items-center justify-center h-9 px-4 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 transition-opacity"
          >
            Back to documents
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <EditorWorkspace
        rawContent={rawContent}
        onContentChange={setRawContent}
        onCursorChange={setCursor}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        theme={theme}
      />
      <StatusBar
        line={cursor.line}
        wordCount={wordCount}
        isOnline={isOnline}
        viewMode={viewMode}
      />
    </div>
  );
}
