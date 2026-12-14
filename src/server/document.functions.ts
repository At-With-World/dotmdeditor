import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { MarkdownDocument } from '../domain/entities/document';
import type { UserSession } from '../domain/entities/user';
import { MAX_SINGLE_FILE_BYTES } from '../domain/services/import-parser';
import {
  getOptionalSession,
  requireSession,
} from '../infrastructure/auth/session-provider';
import { createServerContainer } from './container';

const UNAUTHORIZED_MSG = 'Unauthorized: please sign in to access your documents.';

export const getSessionFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<UserSession | null> => {
    return await getOptionalSession();
  },
);

export const getDocumentsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<MarkdownDocument[]> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { documents } = createServerContainer();
    return await documents.listDocuments(currentUser.id);
  },
);

const docIdSchema = z.object({
  id: z.string().min(1),
});

export const getDocumentByIdFn = createServerFn({ method: 'GET' })
  .validator((input: z.infer<typeof docIdSchema>) => docIdSchema.parse(input))
  .handler(async ({ data }): Promise<MarkdownDocument | null> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { documents } = createServerContainer();
    return await documents.getDocumentById(currentUser.id, data.id);
  });

const createDocumentSchema = z.object({
  folderId: z.string().min(1).nullable().optional(),
  title: z.string().min(1).max(200),
  rawContent: z.string().max(MAX_SINGLE_FILE_BYTES),
});

export const createDocumentFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof createDocumentSchema>) =>
    createDocumentSchema.parse(input),
  )
  .handler(async ({ data }): Promise<MarkdownDocument> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { documents } = createServerContainer();
    return await documents.createDocument(currentUser.id, data);
  });

const saveDocumentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  rawContent: z.string().max(MAX_SINGLE_FILE_BYTES),
});

export const saveDocumentFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof saveDocumentSchema>) =>
    saveDocumentSchema.parse(input),
  )
  .handler(async ({ data }): Promise<{ readonly success: true; readonly updatedAt: string }> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { documents } = createServerContainer();
    return await documents.saveDocument(currentUser.id, data);
  });

const renameDocumentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
});

export const renameDocumentFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof renameDocumentSchema>) =>
    renameDocumentSchema.parse(input),
  )
  .handler(async ({ data }): Promise<{ readonly success: true; readonly updatedAt: string }> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { documents } = createServerContainer();
    return await documents.renameDocument(currentUser.id, data);
  });

const moveDocumentSchema = z.object({
  id: z.string().min(1),
  folderId: z.string().min(1).nullable(),
});

export const moveDocumentFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof moveDocumentSchema>) =>
    moveDocumentSchema.parse(input),
  )
  .handler(async ({ data }): Promise<{ readonly success: true; readonly updatedAt: string }> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { documents } = createServerContainer();
    return await documents.moveDocument(currentUser.id, data);
  });

export const deleteDocumentFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof docIdSchema>) => docIdSchema.parse(input))
  .handler(async ({ data }): Promise<{ readonly success: true }> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { documents } = createServerContainer();
    return await documents.deleteDocument(currentUser.id, data.id);
  });
