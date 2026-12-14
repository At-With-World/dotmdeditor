import { normalizeFolderName, type Folder } from '../../domain/entities/folder.ts';
import type { DocumentRepository } from '../../domain/repositories/document-repository';
import type { FolderRepository } from '../../domain/repositories/folder-repository';
import type { Clock, IdGenerator } from '../../domain/repositories/ports';
import { wouldCreateFolderCycle } from '../../domain/services/folder-tree.ts';

export interface FolderUseCaseDeps {
  readonly folderRepo: FolderRepository;
  readonly documentRepo: DocumentRepository;
  readonly idGenerator: IdGenerator;
  readonly clock: Clock;
}

export function createFolderUseCases(deps: FolderUseCaseDeps) {
  const { folderRepo, documentRepo, idGenerator, clock } = deps;

  return {
    async listFolders(userId: string): Promise<Folder[]> {
      return await folderRepo.listByUser(userId);
    },

    async createFolder(
      userId: string,
      input: { readonly name: string; readonly parentId?: string | null },
    ): Promise<Folder> {
      const parentId = input.parentId ?? null;
      if (parentId) {
        const exists = await folderRepo.existsForUser(parentId, userId);
        if (!exists) {
          throw new Error('Parent folder not found.');
        }
      }

      const now = clock.nowIso();
      const newFolder: Folder = {
        id: idGenerator.nextId(),
        userId,
        name: normalizeFolderName(input.name),
        parentId,
        createdAt: now,
        updatedAt: now,
      };

      await folderRepo.create(newFolder);
      return newFolder;
    },

    async renameFolder(
      userId: string,
      input: { readonly id: string; readonly name: string },
    ): Promise<{ readonly success: true; readonly updatedAt: string }> {
      const now = clock.nowIso();
      await folderRepo.updateName({
        id: input.id,
        userId,
        name: normalizeFolderName(input.name),
        updatedAt: now,
      });
      return { success: true, updatedAt: now };
    },

    async moveFolder(
      userId: string,
      input: { readonly id: string; readonly parentId: string | null },
    ): Promise<{ readonly success: true; readonly updatedAt: string }> {
      if (input.parentId === input.id) {
        throw new Error('Cannot move a folder into itself.');
      }

      const userFolders = await folderRepo.listByUser(userId);
      const folderIds = new Set(userFolders.map((f) => f.id));

      if (!folderIds.has(input.id)) {
        throw new Error('Folder not found.');
      }

      if (input.parentId !== null) {
        if (!folderIds.has(input.parentId)) {
          throw new Error('Destination folder not found.');
        }
        if (wouldCreateFolderCycle(input.id, input.parentId, userFolders)) {
          throw new Error('Cannot move a folder into one of its own subfolders.');
        }
      }

      const now = clock.nowIso();
      await folderRepo.updateParent({
        id: input.id,
        userId,
        parentId: input.parentId,
        updatedAt: now,
      });
      return { success: true, updatedAt: now };
    },

    async deleteFolder(
      userId: string,
      id: string,
    ): Promise<{ readonly success: true; readonly movedToParentId: string | null }> {
      const target = await folderRepo.findByIdForUser(id, userId);
      if (!target) {
        throw new Error('Folder not found.');
      }

      const now = clock.nowIso();
      const parentId = target.parentId ?? null;

      await folderRepo.reparentChildFolders({
        fromParentId: id,
        toParentId: parentId,
        userId,
        updatedAt: now,
      });

      await documentRepo.reparentDocumentsInFolder({
        fromFolderId: id,
        toFolderId: parentId,
        userId,
        updatedAt: now,
      });

      await folderRepo.deleteForUser(id, userId);

      return { success: true, movedToParentId: parentId };
    },
  };
}

export type FolderUseCases = ReturnType<typeof createFolderUseCases>;
