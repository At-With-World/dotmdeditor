import React, { createContext, useContext } from 'react';
import type { MarkdownDocumentEntity } from '../shared/db/schema';
import type { ThemeMode, UserSession } from '../shared/types';

export interface ActiveDocumentControls {
  readonly docId: string;
  readonly title: string;
  readonly isSynced: boolean;
  readonly isSaving: boolean;
  readonly onTitleChange: (title: string) => void;
  readonly onManualSave: () => void;
  readonly onExportMarkdown: () => void;
}

export interface EditorLayoutContextValue {
  readonly user: UserSession;
  readonly documents: readonly MarkdownDocumentEntity[];
  readonly theme: ThemeMode;
  readonly isOnline: boolean;
  readonly isCreating: boolean;
  readonly createNewDocument: () => Promise<void>;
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
