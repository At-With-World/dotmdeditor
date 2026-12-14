import type { MarkdownDocument } from './document';

export interface Folder {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FolderTreeNode {
  readonly folder: Folder;
  readonly children: readonly FolderTreeNode[];
  readonly documents: readonly MarkdownDocument[];
  readonly totalDocCount: number;
}

export interface FlattenedFolderOption {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly depth: number;
}

export const DEFAULT_FOLDER_NAME = 'Untitled Folder';

export function normalizeFolderName(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed : DEFAULT_FOLDER_NAME;
}
