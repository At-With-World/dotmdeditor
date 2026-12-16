import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import type { PublicSharedDocument } from '../domain/entities/document';
import type { DocumentShareInfo } from '../domain/entities/share';
import { requireSession } from '../infrastructure/auth/session-provider';
import { createServerContainer } from './container';

const UNAUTHORIZED_MSG = 'Unauthorized: please sign in to manage document sharing.';

const documentIdSchema = z.object({
  documentId: z.string().min(1).max(128),
});

const shareExpirySchema = z.enum(['never', '24h', '7d', '30d']);

const updateExpirySchema = z.object({
  documentId: z.string().min(1).max(128),
  expiry: shareExpirySchema.default('never'),
});

const enableShareSchema = z.object({
  documentId: z.string().min(1).max(128),
  expiry: shareExpirySchema.default('never'),
  allowDownload: z.boolean().default(false),
  allowDownloadPdf: z.boolean().default(false),
});

const updateAllowDownloadSchema = z.object({
  documentId: z.string().min(1).max(128),
  allowDownload: z.boolean(),
});

const updateAllowDownloadPdfSchema = z.object({
  documentId: z.string().min(1).max(128),
  allowDownloadPdf: z.boolean(),
});

const publicTokenSchema = z.object({
  token: z.string().min(1).max(128),
});

export const getSharedDocumentIdsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<string[]> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { shares } = createServerContainer();
    return await shares.listSharedDocumentIds(currentUser.id);
  },
);

export const getDocumentShareFn = createServerFn({ method: 'GET' })
  .validator((input: z.infer<typeof documentIdSchema>) =>
    documentIdSchema.parse(input),
  )
  .handler(async ({ data }): Promise<DocumentShareInfo | null> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { shares } = createServerContainer();
    return await shares.getDocumentShare(currentUser.id, data.documentId);
  });

export const enableDocumentShareFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof enableShareSchema>) =>
    enableShareSchema.parse(input),
  )
  .handler(async ({ data }): Promise<DocumentShareInfo> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { shares } = createServerContainer();
    return await shares.enableDocumentShare(currentUser.id, data);
  });

export const updateShareExpiryFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof updateExpirySchema>) =>
    updateExpirySchema.parse(input),
  )
  .handler(async ({ data }): Promise<DocumentShareInfo> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { shares } = createServerContainer();
    return await shares.updateShareExpiry(currentUser.id, data);
  });

export const updateShareAllowDownloadFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof updateAllowDownloadSchema>) =>
    updateAllowDownloadSchema.parse(input),
  )
  .handler(async ({ data }): Promise<DocumentShareInfo> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { shares } = createServerContainer();
    return await shares.updateShareAllowDownload(currentUser.id, data);
  });

export const updateShareAllowDownloadPdfFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof updateAllowDownloadPdfSchema>) =>
    updateAllowDownloadPdfSchema.parse(input),
  )
  .handler(async ({ data }): Promise<DocumentShareInfo> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { shares } = createServerContainer();
    return await shares.updateShareAllowDownloadPdf(currentUser.id, data);
  });

export const regenerateShareTokenFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof documentIdSchema>) =>
    documentIdSchema.parse(input),
  )
  .handler(async ({ data }): Promise<DocumentShareInfo> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { shares } = createServerContainer();
    return await shares.regenerateShareToken(currentUser.id, data.documentId);
  });

export const revokeDocumentShareFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof documentIdSchema>) =>
    documentIdSchema.parse(input),
  )
  .handler(async ({ data }): Promise<{ readonly success: true }> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { shares } = createServerContainer();
    return await shares.revokeDocumentShare(currentUser.id, data.documentId);
  });

/**
 * Unauthenticated public read-only document lookup by high-entropy share token.
 * Strictly projects only public content fields — never exposes documentId, userId, folderId, or PII.
 */
export const getPublicDocumentByTokenFn = createServerFn({ method: 'GET' })
  .validator((input: z.infer<typeof publicTokenSchema>) =>
    publicTokenSchema.parse(input),
  )
  .handler(async ({ data }): Promise<PublicSharedDocument | null> => {
    // Prevent caching of capability-URL responses and block search engine indexing
    setResponseHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    setResponseHeader('X-Robots-Tag', 'noindex, nofollow');
    setResponseHeader('Referrer-Policy', 'no-referrer');

    const { shares } = createServerContainer();
    return await shares.getPublicDocumentByToken(data.token);
  });
