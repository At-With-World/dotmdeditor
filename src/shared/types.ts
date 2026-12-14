export type {
  UserEntity,
  FolderEntity,
  MarkdownDocumentEntity,
  DocumentShareEntity,
  ViewMode,
} from './db/schema';

export type ShareExpiryOption = 'never' | '24h' | '7d' | '30d';

export interface DocumentShareInfo {
  readonly documentId: string;
  readonly shareToken: string;
  readonly isActive: boolean;
  readonly expiresAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PublicSharedDocument {
  readonly title: string;
  readonly rawContent: string;
  readonly updatedAt: string;
  readonly sharedAt: string;
  readonly expiresAt: string | null;
}

export interface UserSession {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly createdAt: string;
}

export interface Folder {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface MarkdownDocument {
  readonly id: string;
  readonly userId: string;
  readonly folderId: string | null;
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
