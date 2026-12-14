import type { Folder } from '../entities/folder';

export interface FolderRepository {
  listByUser(userId: string): Promise<Folder[]>;
  findByIdForUser(id: string, userId: string): Promise<Folder | null>;
  existsForUser(id: string, userId: string): Promise<boolean>;
  create(folder: Folder): Promise<void>;
  updateName(params: {
    readonly id: string;
    readonly userId: string;
    readonly name: string;
    readonly updatedAt: string;
  }): Promise<void>;
  updateParent(params: {
    readonly id: string;
    readonly userId: string;
    readonly parentId: string | null;
    readonly updatedAt: string;
  }): Promise<void>;
  reparentChildFolders(params: {
    readonly fromParentId: string;
    readonly toParentId: string | null;
    readonly userId: string;
    readonly updatedAt: string;
  }): Promise<void>;
  deleteForUser(id: string, userId: string): Promise<void>;
}
