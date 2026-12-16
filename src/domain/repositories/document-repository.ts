import type { FrontmatterData, MarkdownDocument } from '../entities/document';

export interface DocumentMetadata {
  readonly id: string;
  readonly userId: string;
  readonly folderId: string | null;
  readonly title: string;
  readonly frontmatter: FrontmatterData;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DocumentRepository {
  listByUser(userId: string): Promise<MarkdownDocument[]>;
  listMetadataByUser(params: {
    readonly userId: string;
    readonly folderId?: string | null;
    readonly limit?: number;
  }): Promise<DocumentMetadata[]>;
  findByIdForUser(id: string, userId: string): Promise<MarkdownDocument | null>;
  findByFolderAndTitle(params: {
    readonly userId: string;
    readonly folderId: string | null;
    readonly title: string;
  }): Promise<MarkdownDocument | null>;
  searchByUser(params: {
    readonly userId: string;
    readonly query: string;
    readonly folderIds?: readonly string[];
    readonly limit: number;
  }): Promise<MarkdownDocument[]>;
  existsForUser(id: string, userId: string): Promise<boolean>;
  create(doc: MarkdownDocument): Promise<void>;
  updateContent(params: {
    readonly id: string;
    readonly userId: string;
    readonly title: string;
    readonly frontmatter: FrontmatterData;
    readonly rawContent: string;
    readonly bodyContent: string;
    readonly updatedAt: string;
  }): Promise<void>;
  updateTitle(params: {
    readonly id: string;
    readonly userId: string;
    readonly title: string;
    readonly updatedAt: string;
  }): Promise<void>;
  updateFolder(params: {
    readonly id: string;
    readonly userId: string;
    readonly folderId: string | null;
    readonly updatedAt: string;
  }): Promise<void>;
  reparentDocumentsInFolder(params: {
    readonly fromFolderId: string;
    readonly toFolderId: string | null;
    readonly userId: string;
    readonly updatedAt: string;
  }): Promise<void>;
  deleteForUser(id: string, userId: string): Promise<void>;
}
