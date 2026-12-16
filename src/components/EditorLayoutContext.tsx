import React, { createContext, useContext } from 'react';
import type { MarkdownDocument } from '../domain/entities/document';
import type { Folder } from '../domain/entities/folder';
import type { ThemeMode } from '../domain/entities/ui';
import type { UserSession } from '../domain/entities/user';
import type { GuideCategoryId } from '../domain/services/markdown-guide';

export interface ActiveDocumentControls {
  readonly docId: string;
  readonly title: string;
  readonly isSynced: boolean;
  readonly isSaving: boolean;
  readonly isShared: boolean;
  readonly isExportingPdf: boolean;
  readonly onTitleChange: (title: string) => void;
  readonly onManualSave: () => void;
  readonly onExportMarkdown: () => void;
  readonly onExportPdf: () => void;
  readonly onOpenShare: () => void;
  readonly onInsertSnippet?: (markdown: string) => void;
}

export interface EditorLayoutContextValue {
  readonly user: UserSession;
  readonly folders: readonly Folder[];
  readonly documents: readonly MarkdownDocument[];
  readonly sharedDocIds: ReadonlySet<string>;
  readonly theme: ThemeMode;
  readonly isOnline: boolean;
  readonly isCreating: boolean;
  readonly createNewDocument: (folderId?: string | null) => Promise<void>;
  readonly createNewFolder: (
    name: string,
    parentId?: string | null,
  ) => Promise<Folder | null>;
  readonly openImportModal: (folderId?: string | null) => void;
  readonly openShareModal: (docId: string, docTitle: string) => void;
  readonly openHelpModal: (category?: GuideCategoryId) => void;
  readonly syncDocumentInList: (doc: {
    readonly id: string;
    readonly title: string;
    readonly rawContent: string;
    readonly updatedAt: string;
  }) => void;
  readonly setActiveControls: (controls: ActiveDocumentControls | null) => void;
  readonly pushToast: (type: 'success' | 'error', message: string) => void;
}

const EditorLayoutContext = createContext<EditorLayoutContextValue | null>(null);

export const EditorLayoutProvider: React.FC<{
  readonly value: EditorLayoutContextValue;
  readonly children: React.ReactNode;
}> = ({ value, children }) => {
  return (
    <EditorLayoutContext.Provider value={value}>
      {children}
    </EditorLayoutContext.Provider>
  );
};

export function useEditorLayout(): EditorLayoutContextValue {
  const ctx = useContext(EditorLayoutContext);
  if (!ctx) {
    throw new Error('useEditorLayout must be used within EditorLayoutProvider');
  }
  return ctx;
}
