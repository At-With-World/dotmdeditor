import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { FileQuestion } from 'lucide-react';
import type { CodeMirrorEditorHandle } from '../../components/CodeMirrorEditor';
import { useEditorLayout } from '../../components/EditorLayoutContext';
import { EditorWorkspace } from '../../components/EditorWorkspace';
import { PdfPrintPortal } from '../../components/PdfPrintPortal';
import { StatusBar } from '../../components/StatusBar';
import type { CursorPosition, ViewMode } from '../../domain/entities/ui';
import { countWords } from '../../domain/services/markdown';
import { downloadMarkdownFile } from '../../infrastructure/browser/file-download';
import { useDocumentSync, type SaveDocumentAdapter } from '../../lib/use-document-sync';
import {
  getDocumentByIdFn,
  saveDocumentFn,
} from '../../server/document.functions';

export const Route = createFileRoute('/editor/$docId')({
  loader: async ({ params }) => {
    const document = await getDocumentByIdFn({ data: { id: params.docId } });
    return { document };
  },
  component: EditorDocumentRoute,
});

const saveDocumentViaRpc: SaveDocumentAdapter = async (input) => {
  return await saveDocumentFn({ data: input });
};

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

  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [cursor, setCursor] = useState<CursorPosition>({ line: 1, ch: 1 });
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const editorHandleRef = useRef<CodeMirrorEditorHandle | null>(null);

  const { state, isSynced, isSaving, setTitle, setRawContent, manualSave } =
    useDocumentSync({
      docId,
      serverDoc,
      isOnline,
      saveDocument: saveDocumentViaRpc,
      onSynced: syncDocumentInList,
      onToast: pushToast,
    });

  // Reset cursor when switching documents
  useEffect(() => {
    setCursor({ line: 1, ch: 1 });
  }, [docId]);

  const handleExportMarkdown = useCallback(() => {
    downloadMarkdownFile(state.title, state.rawContent);
  }, [state.rawContent, state.title]);

  const handleExportPdf = useCallback(() => {
    setIsExportingPdf(true);
  }, []);

  const handleExportPdfDone = useCallback(() => {
    setIsExportingPdf(false);
  }, []);

  const isShared = sharedDocIds.has(docId);

  const handleOpenShare = useCallback(() => {
    openShareModal(docId, state.title.trim() || 'Untitled note');
  }, [docId, openShareModal, state.title]);

  const handleInsertSnippet = useCallback(
    (snippet: string) => {
      if (editorHandleRef.current) {
        editorHandleRef.current.insertText(`\n${snippet}\n`);
      } else {
        const separator = state.rawContent.endsWith('\n') ? '\n' : '\n\n';
        setRawContent(`${state.rawContent}${separator}${snippet}\n`);
      }
      pushToast('success', 'Snippet inserted into note');
    },
    [pushToast, setRawContent, state.rawContent],
  );

  // Register document controls in shared HeaderNav
  useEffect(() => {
    if (!serverDoc) {
      setActiveControls(null);
      return;
    }

    setActiveControls({
      docId,
      title: state.title,
      isSynced,
      isSaving,
      isShared,
      isExportingPdf,
      onTitleChange: setTitle,
      onManualSave: manualSave,
      onExportMarkdown: handleExportMarkdown,
      onExportPdf: handleExportPdf,
      onOpenShare: handleOpenShare,
      onInsertSnippet: handleInsertSnippet,
    });

    return () => {
      setActiveControls(null);
    };
  }, [
    docId,
    handleExportMarkdown,
    handleExportPdf,
    handleInsertSnippet,
    handleOpenShare,
    isExportingPdf,
    isSaving,
    isShared,
    isSynced,
    manualSave,
    serverDoc,
    setActiveControls,
    setTitle,
    state.title,
  ]);

  const wordCount = useMemo(() => countWords(state.rawContent), [state.rawContent]);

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
              This note may have been deleted, or you may not have access to it.
            </p>
          </div>
          <Link
            to="/editor"
            className="inline-flex items-center justify-center h-9 px-4 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 transition-opacity"
          >
            Back to notes
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <EditorWorkspace
        rawContent={state.rawContent}
        onContentChange={setRawContent}
        onCursorChange={setCursor}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        theme={theme}
        isOnline={isOnline}
        onToast={pushToast}
        editorHandleRef={editorHandleRef}
      />
      <StatusBar
        line={cursor.line}
        wordCount={wordCount}
        isOnline={isOnline}
        viewMode={viewMode}
      />
      <PdfPrintPortal
        isOpen={isExportingPdf}
        title={state.title}
        rawContent={state.rawContent}
        onDone={handleExportPdfDone}
      />
    </div>
  );
}
