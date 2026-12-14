import { and, asc, eq } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type { Folder } from '../../domain/entities/folder';
import type { FolderRepository } from '../../domain/repositories/folder-repository';
import { folders } from './schema';

export function createD1FolderRepository(
  db: DrizzleD1Database,
): FolderRepository {
  return {
    async listByUser(userId) {
      return await db
        .select()
        .from(folders)
        .where(eq(folders.userId, userId))
        .orderBy(asc(folders.name));
    },

    async findByIdForUser(id, userId) {
      const rows = await db
        .select()
        .from(folders)
        .where(and(eq(folders.id, id), eq(folders.userId, userId)))
        .limit(1);
      return rows[0] ?? null;
    },

    async existsForUser(id, userId) {
      const rows = await db
        .select({ id: folders.id })
        .from(folders)
        .where(and(eq(folders.id, id), eq(folders.userId, userId)))
        .limit(1);
      return rows.length > 0;
    },

    async create(folder: Folder) {
      await db.insert(folders).values(folder);
    },

    async updateName(params) {
      await db
        .update(folders)
        .set({
          name: params.name,
          updatedAt: params.updatedAt,
        })
        .where(and(eq(folders.id, params.id), eq(folders.userId, params.userId)));
    },

    async updateParent(params) {
      await db
        .update(folders)
        .set({
          parentId: params.parentId,
          updatedAt: params.updatedAt,
        })
        .where(and(eq(folders.id, params.id), eq(folders.userId, params.userId)));
    },

    async reparentChildFolders(params) {
      await db
        .update(folders)
        .set({
          parentId: params.toParentId,
          updatedAt: params.updatedAt,
        })
        .where(
          and(
            eq(folders.parentId, params.fromParentId),
            eq(folders.userId, params.userId),
          ),
        );
    },

    async deleteForUser(id, userId) {
      await db
        .delete(folders)
        .where(and(eq(folders.id, id), eq(folders.userId, userId)));
    },
  };
}
