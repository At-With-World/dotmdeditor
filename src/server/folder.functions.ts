import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { drizzle } from 'drizzle-orm/d1';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  folders,
  markdownDocuments,
  type FolderEntity,
} from '../shared/db/schema';
import type { UserSession } from '../shared/types';
import { createAuth, getWorkerEnv } from './auth';

async function requireSession(): Promise<UserSession> {
  const auth = createAuth();
  const headers = getRequestHeaders();
  const result = await auth.api.getSession({ headers });

  if (!result?.user) {
    throw new Error('Unauthorized: please sign in to access your folders.');
  }

  return {
    id: result.user.id,
    email: result.user.email,
    name: result.user.name,
    createdAt:
      result.user.createdAt instanceof Date
        ? result.user.createdAt.toISOString()
        : String(result.user.createdAt),
  };
}

export const getFoldersFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<FolderEntity[]> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    return await db
      .select()
      .from(folders)
      .where(eq(folders.userId, currentUser.id))
      .orderBy(asc(folders.name));
  },
);

const createFolderSchema = z.object({
  name: z.string().min(1).max(120),
  parentId: z.string().min(1).nullable().optional(),
});

export const createFolderFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof createFolderSchema>) =>
    createFolderSchema.parse(input),
  )
  .handler(async ({ data }): Promise<FolderEntity> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    const parentId = data.parentId ?? null;
    if (parentId) {
      const parentRows = await db
        .select({ id: folders.id })
        .from(folders)
        .where(and(eq(folders.id, parentId), eq(folders.userId, currentUser.id)))
        .limit(1);
      if (parentRows.length === 0) {
        throw new Error('Parent folder not found.');
      }
    }

    const now = new Date().toISOString();
    const newFolder: FolderEntity = {
      id: crypto.randomUUID(),
      userId: currentUser.id,
      name: data.name.trim() || 'Untitled Folder',
      parentId,
      createdAt: now,
      updatedAt: now,
    };

    await db.insert(folders).values(newFolder);
    return newFolder;
  });

const renameFolderSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
});

export const renameFolderFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof renameFolderSchema>) =>
    renameFolderSchema.parse(input),
  )
  .handler(async ({ data }): Promise<{ readonly success: true; readonly updatedAt: string }> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);
    const now = new Date().toISOString();

    await db
      .update(folders)
      .set({
        name: data.name.trim() || 'Untitled Folder',
        updatedAt: now,
      })
      .where(and(eq(folders.id, data.id), eq(folders.userId, currentUser.id)));

    return { success: true, updatedAt: now };
  });

const moveFolderSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().min(1).nullable(),
});

export const moveFolderFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof moveFolderSchema>) =>
    moveFolderSchema.parse(input),
  )
  .handler(async ({ data }): Promise<{ readonly success: true; readonly updatedAt: string }> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    if (data.parentId === data.id) {
      throw new Error('Cannot move a folder into itself.');
    }

    const userFolders = await db
      .select({ id: folders.id, parentId: folders.parentId })
      .from(folders)
      .where(eq(folders.userId, currentUser.id));

    const folderMap = new Map(userFolders.map((f) => [f.id, f.parentId]));
    if (!folderMap.has(data.id)) {
      throw new Error('Folder not found.');
    }

    if (data.parentId !== null) {
      if (!folderMap.has(data.parentId)) {
        throw new Error('Destination folder not found.');
      }
      // Walk up ancestors from data.parentId to prevent cycles
      let cursor: string | null | undefined = data.parentId;
      const visited = new Set<string>();
      while (cursor) {
        if (cursor === data.id) {
          throw new Error('Cannot move a folder into one of its own subfolders.');
        }
        if (visited.has(cursor)) {
          break;
        }
        visited.add(cursor);
        cursor = folderMap.get(cursor) ?? null;
      }
    }

    const now = new Date().toISOString();
    await db
      .update(folders)
      .set({
        parentId: data.parentId,
        updatedAt: now,
      })
      .where(and(eq(folders.id, data.id), eq(folders.userId, currentUser.id)));

    return { success: true, updatedAt: now };
  });

const deleteFolderSchema = z.object({
  id: z.string().min(1),
});

export const deleteFolderFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof deleteFolderSchema>) =>
    deleteFolderSchema.parse(input),
  )
  .handler(
    async ({
      data,
    }): Promise<{ readonly success: true; readonly movedToParentId: string | null }> => {
      const currentUser = await requireSession();
      const { DB } = getWorkerEnv();
      const db = drizzle(DB);

      const targetRows = await db
        .select()
        .from(folders)
        .where(and(eq(folders.id, data.id), eq(folders.userId, currentUser.id)))
        .limit(1);

      const target = targetRows[0];
      if (!target) {
        throw new Error('Folder not found.');
      }

      const now = new Date().toISOString();
      const parentId = target.parentId ?? null;

      // Move direct child folders up to the deleted folder's parent
      await db
        .update(folders)
        .set({ parentId, updatedAt: now })
        .where(
          and(
            eq(folders.parentId, data.id),
            eq(folders.userId, currentUser.id),
          ),
        );

      // Move direct child documents up to the deleted folder's parent
      await db
        .update(markdownDocuments)
        .set({ folderId: parentId, updatedAt: now })
        .where(
          and(
            eq(markdownDocuments.folderId, data.id),
            eq(markdownDocuments.userId, currentUser.id),
          ),
        );

      // Delete the folder itself
      await db
        .delete(folders)
        .where(and(eq(folders.id, data.id), eq(folders.userId, currentUser.id)));

      return { success: true, movedToParentId: parentId };
    },
  );
