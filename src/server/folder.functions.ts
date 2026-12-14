import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { Folder } from '../domain/entities/folder';
import { requireSession } from '../infrastructure/auth/session-provider';
import { createServerContainer } from './container';

const UNAUTHORIZED_MSG = 'Unauthorized: please sign in to access your folders.';

export const getFoldersFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Folder[]> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { folders } = createServerContainer();
    return await folders.listFolders(currentUser.id);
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
  .handler(async ({ data }): Promise<Folder> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { folders } = createServerContainer();
    return await folders.createFolder(currentUser.id, data);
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
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { folders } = createServerContainer();
    return await folders.renameFolder(currentUser.id, data);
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
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { folders } = createServerContainer();
    return await folders.moveFolder(currentUser.id, data);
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
      const currentUser = await requireSession(UNAUTHORIZED_MSG);
      const { folders } = createServerContainer();
      return await folders.deleteFolder(currentUser.id, data.id);
    },
  );
