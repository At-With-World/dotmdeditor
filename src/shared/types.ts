export type { UserEntity, MarkdownDocumentEntity, ViewMode } from './db/schema';

export interface UserSession {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly createdAt: string;
}

export interface MarkdownDocument {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly frontmatter: Record<string, unknown>;
  readonly rawContent: string;
  readonly bodyContent: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CursorPosition {
  readonly line: number;
  readonly ch: number;
}

export interface EditorState {
  readonly viewMode: 'split' | 'edit' | 'preview';
  readonly isDirty: boolean;
  readonly cursorPosition: CursorPosition;
  readonly activeAdvancedPlugins: readonly string[];
}

export type ThemeMode = 'light' | 'dark';
