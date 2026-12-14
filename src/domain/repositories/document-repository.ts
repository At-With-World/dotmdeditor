import type { FrontmatterData, MarkdownDocument } from '../entities/document';

export interface DocumentRepository {
  listByUser(userId: string): Promise<MarkdownDocument[]>;
  findByIdForUser(id: string, userId: string): Promise<MarkdownDocument | null>;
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
