import React, { createContext, useContext } from 'react';
import type { FolderEntity, MarkdownDocumentEntity } from '../shared/db/schema';
import type { ThemeMode, UserSession } from '../shared/types';

export interface ActiveDocumentControls {
  readonly docId: string;
  readonly title: string;
  readonly isSynced: boolean;
  readonly isSaving: boolean;
  readonly isShared: boolean;
  readonly onTitleChange: (title: string) => void;
  readonly onManualSave: () => void;
  readonly onExportMarkdown: () => void;
  readonly onOpenShare: () => void;
}

export interface EditorLayoutContextValue {
  readonly user: UserSession;
  readonly folders?: readonly FolderEntity[];
  readonly documents: readonly MarkdownDocumentEntity[];
  readonly sharedDocIds: ReadonlySet<string>;
  readonly theme: ThemeMode;
  readonly isOnline: boolean;
  readonly isCreating: boolean;
  readonly createNewDocument: (folderId?: string | null) => Promise<void>;
  readonly createNewFolder?: (
    name: string,
    parentId?: string | null,
  ) => Promise<FolderEntity | null>;
  readonly openShareModal: (docId: string, docTitle: string) => void;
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
