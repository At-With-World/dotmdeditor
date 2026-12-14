import {
  normalizeDocumentTitle,
  type MarkdownDocument,
} from '../../domain/entities/document.ts';
import type { DocumentRepository } from '../../domain/repositories/document-repository';
import type { FolderRepository } from '../../domain/repositories/folder-repository';
import type { Clock, IdGenerator } from '../../domain/repositories/ports';
import { parseFrontmatter } from '../../domain/services/markdown.ts';

export interface DocumentUseCaseDeps {
  readonly documentRepo: DocumentRepository;
  readonly folderRepo: FolderRepository;
  readonly idGenerator: IdGenerator;
  readonly clock: Clock;
}

export function createDocumentUseCases(deps: DocumentUseCaseDeps) {
  const { documentRepo, folderRepo, idGenerator, clock } = deps;

  return {
    async listDocuments(userId: string): Promise<MarkdownDocument[]> {
      return await documentRepo.listByUser(userId);
    },

    async getDocumentById(userId: string, id: string): Promise<MarkdownDocument | null> {
      return await documentRepo.findByIdForUser(id, userId);
    },

    async createDocument(
      userId: string,
      input: {
        readonly id?: string;
        readonly folderId?: string | null;
        readonly title: string;
        readonly rawContent: string;
      },
    ): Promise<MarkdownDocument> {
      const folderId = input.folderId ?? null;
      if (folderId) {
        const exists = await folderRepo.existsForUser(folderId, userId);
        if (!exists) {
          throw new Error('Target folder not found.');
        }
      }

      const now = clock.nowIso();
      const parsed = parseFrontmatter(input.rawContent);
      const newDoc: MarkdownDocument = {
        id: input.id ?? idGenerator.nextId(),
        userId,
        folderId,
        title: normalizeDocumentTitle(input.title),
        frontmatter: parsed.frontmatter,
        rawContent: input.rawContent,
        bodyContent: parsed.bodyContent,
        createdAt: now,
        updatedAt: now,
      };

      await documentRepo.create(newDoc);
      return newDoc;
    },

    async saveDocument(
      userId: string,
      input: {
        readonly id: string;
        readonly title: string;
        readonly rawContent: string;
      },
    ): Promise<{ readonly success: true; readonly updatedAt: string }> {
      const now = clock.nowIso();
      const parsed = parseFrontmatter(input.rawContent);
      const title = normalizeDocumentTitle(input.title);

      const exists = await documentRepo.existsForUser(input.id, userId);
      if (exists) {
        await documentRepo.updateContent({
          id: input.id,
          userId,
          title,
          frontmatter: parsed.frontmatter,
          rawContent: input.rawContent,
          bodyContent: parsed.bodyContent,
          updatedAt: now,
        });
      } else {
        await documentRepo.create({
          id: input.id,
          userId,
          folderId: null,
          title,
          frontmatter: parsed.frontmatter,
          rawContent: input.rawContent,
          bodyContent: parsed.bodyContent,
          createdAt: now,
          updatedAt: now,
        });
      }

      return { success: true, updatedAt: now };
    },

    async renameDocument(
      userId: string,
      input: { readonly id: string; readonly title: string },
    ): Promise<{ readonly success: true; readonly updatedAt: string }> {
      const now = clock.nowIso();
      await documentRepo.updateTitle({
        id: input.id,
        userId,
        title: normalizeDocumentTitle(input.title),
        updatedAt: now,
      });
      return { success: true, updatedAt: now };
    },

    async moveDocument(
      userId: string,
      input: { readonly id: string; readonly folderId: string | null },
    ): Promise<{ readonly success: true; readonly updatedAt: string }> {
      if (input.folderId) {
        const exists = await folderRepo.existsForUser(input.folderId, userId);
        if (!exists) {
          throw new Error('Target folder not found.');
        }
      }

      const now = clock.nowIso();
      await documentRepo.updateFolder({
        id: input.id,
        userId,
        folderId: input.folderId,
        updatedAt: now,
      });
      return { success: true, updatedAt: now };
    },

    async deleteDocument(
      userId: string,
      id: string,
    ): Promise<{ readonly success: true }> {
      await documentRepo.deleteForUser(id, userId);
      return { success: true };
    },
  };
}

export type DocumentUseCases = ReturnType<typeof createDocumentUseCases>;
