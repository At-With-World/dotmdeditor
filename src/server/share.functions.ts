import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders, setResponseHeader } from '@tanstack/react-start/server';
import { drizzle } from 'drizzle-orm/d1';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { documentShares, markdownDocuments } from '../shared/db/schema';
import type {
  DocumentShareInfo,
  PublicSharedDocument,
  ShareExpiryOption,
  UserSession,
} from '../shared/types';
import { createAuth, getWorkerEnv } from './auth';

const SHARE_TOKEN_REGEX = /^[A-Za-z0-9_-]{24,64}$/;

/**
 * Generates a cryptographically strong 192-bit URL-safe token (32 base64url chars).
 * Completely independent from internal document IDs to prevent enumeration/IDOR.
 */
function generateSecureShareToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function computeExpiresAt(expiry: ShareExpiryOption): string | null {
  if (expiry === 'never') {
    return null;
  }
  const nowMs = Date.now();
  const hoursMap: Record<Exclude<ShareExpiryOption, 'never'>, number> = {
    '24h': 24,
    '7d': 24 * 7,
    '30d': 24 * 30,
  };
  return new Date(nowMs + hoursMap[expiry] * 60 * 60 * 1000).toISOString();
}

function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  return expiresAt <= new Date().toISOString();
}

async function requireSession(): Promise<UserSession> {
  const auth = createAuth();
  const headers = getRequestHeaders();
  const result = await auth.api.getSession({ headers });

  if (!result?.user) {
    throw new Error('Unauthorized: please sign in to manage document sharing.');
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

async function assertDocumentOwnership(
  db: ReturnType<typeof drizzle>,
  documentId: string,
  userId: string,
): Promise<void> {
  const rows = await db
    .select({ id: markdownDocuments.id })
    .from(markdownDocuments)
    .where(
      and(
        eq(markdownDocuments.id, documentId),
        eq(markdownDocuments.userId, userId),
      ),
    )
    .limit(1);

  if (rows.length === 0) {
    throw new Error('Document not found or you do not have permission to share it.');
  }
}

const documentIdSchema = z.object({
  documentId: z.string().min(1).max(128),
});

const shareExpirySchema = z.enum(['never', '24h', '7d', '30d']);

const enableShareSchema = z.object({
  documentId: z.string().min(1).max(128),
  expiry: shareExpirySchema.default('never'),
});

const publicTokenSchema = z.object({
  token: z.string().min(1).max(128),
});

export const getSharedDocumentIdsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<string[]> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    const rows = await db
      .select({
        documentId: documentShares.documentId,
        isActive: documentShares.isActive,
        expiresAt: documentShares.expiresAt,
      })
      .from(documentShares)
      .where(
        and(
          eq(documentShares.userId, currentUser.id),
          eq(documentShares.isActive, true),
        ),
      );

    return rows
      .filter((row) => row.isActive && !isExpired(row.expiresAt))
      .map((row) => row.documentId);
  },
);

export const getDocumentShareFn = createServerFn({ method: 'GET' })
  .validator((input: z.infer<typeof documentIdSchema>) =>
    documentIdSchema.parse(input),
  )
  .handler(async ({ data }): Promise<DocumentShareInfo | null> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    await assertDocumentOwnership(db, data.documentId, currentUser.id);

    const rows = await db
      .select()
      .from(documentShares)
      .where(
        and(
          eq(documentShares.documentId, data.documentId),
          eq(documentShares.userId, currentUser.id),
        ),
      )
      .limit(1);

    const share = rows[0];
    if (!share || !share.isActive) {
      return null;
    }

    if (isExpired(share.expiresAt)) {
      // Clean up expired share record so re-enabling issues a fresh token
      await db
        .delete(documentShares)
        .where(
          and(
            eq(documentShares.id, share.id),
            eq(documentShares.userId, currentUser.id),
          ),
        );
      return null;
    }

    return {
      documentId: share.documentId,
      shareToken: share.shareToken,
      isActive: share.isActive,
      expiresAt: share.expiresAt,
      createdAt: share.createdAt,
      updatedAt: share.updatedAt,
    };
  });

export const enableDocumentShareFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof enableShareSchema>) =>
    enableShareSchema.parse(input),
  )
  .handler(async ({ data }): Promise<DocumentShareInfo> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    await assertDocumentOwnership(db, data.documentId, currentUser.id);

    const now = new Date().toISOString();
    const expiresAt = computeExpiresAt(data.expiry);

    const existing = await db
      .select()
      .from(documentShares)
      .where(
        and(
          eq(documentShares.documentId, data.documentId),
          eq(documentShares.userId, currentUser.id),
        ),
      )
      .limit(1);

    if (existing[0] && existing[0].isActive && !isExpired(existing[0].expiresAt)) {
      await db
        .update(documentShares)
        .set({
          expiresAt,
          updatedAt: now,
        })
        .where(
          and(
            eq(documentShares.id, existing[0].id),
            eq(documentShares.userId, currentUser.id),
          ),
        );

      return {
        documentId: existing[0].documentId,
        shareToken: existing[0].shareToken,
        isActive: true,
        expiresAt,
        createdAt: existing[0].createdAt,
        updatedAt: now,
      };
    }

    // Always issue a brand-new high-entropy token when newly enabling or re-enabling
    const shareToken = generateSecureShareToken();
    if (existing[0]) {
      await db
        .delete(documentShares)
        .where(
          and(
            eq(documentShares.id, existing[0].id),
            eq(documentShares.userId, currentUser.id),
          ),
        );
    }

    const newShare = {
      id: crypto.randomUUID(),
      documentId: data.documentId,
      userId: currentUser.id,
      shareToken,
      isActive: true,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };

    await db.insert(documentShares).values(newShare);

    return {
      documentId: newShare.documentId,
      shareToken: newShare.shareToken,
      isActive: true,
      expiresAt: newShare.expiresAt,
      createdAt: newShare.createdAt,
      updatedAt: newShare.updatedAt,
    };
  });

export const updateShareExpiryFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof enableShareSchema>) =>
    enableShareSchema.parse(input),
  )
  .handler(async ({ data }): Promise<DocumentShareInfo> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    await assertDocumentOwnership(db, data.documentId, currentUser.id);

    const rows = await db
      .select()
      .from(documentShares)
      .where(
        and(
          eq(documentShares.documentId, data.documentId),
          eq(documentShares.userId, currentUser.id),
          eq(documentShares.isActive, true),
        ),
      )
      .limit(1);

    const existing = rows[0];
    if (!existing) {
      throw new Error('Public sharing is not active for this document.');
    }

    const now = new Date().toISOString();
    const expiresAt = computeExpiresAt(data.expiry);

    await db
      .update(documentShares)
      .set({
        expiresAt,
        updatedAt: now,
      })
      .where(
        and(
          eq(documentShares.id, existing.id),
          eq(documentShares.userId, currentUser.id),
        ),
      );

    return {
      documentId: existing.documentId,
      shareToken: existing.shareToken,
      isActive: true,
      expiresAt,
      createdAt: existing.createdAt,
      updatedAt: now,
    };
  });

export const regenerateShareTokenFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof documentIdSchema>) =>
    documentIdSchema.parse(input),
  )
  .handler(async ({ data }): Promise<DocumentShareInfo> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    await assertDocumentOwnership(db, data.documentId, currentUser.id);

    const rows = await db
      .select()
      .from(documentShares)
      .where(
        and(
          eq(documentShares.documentId, data.documentId),
          eq(documentShares.userId, currentUser.id),
          eq(documentShares.isActive, true),
        ),
      )
      .limit(1);

    const existing = rows[0];
    if (!existing) {
      throw new Error('Public sharing is not active for this document.');
    }

    const now = new Date().toISOString();
    const nextToken = generateSecureShareToken();

    await db
      .update(documentShares)
      .set({
        shareToken: nextToken,
        updatedAt: now,
      })
      .where(
        and(
          eq(documentShares.id, existing.id),
          eq(documentShares.userId, currentUser.id),
        ),
      );

    return {
      documentId: existing.documentId,
      shareToken: nextToken,
      isActive: true,
      expiresAt: existing.expiresAt,
      createdAt: existing.createdAt,
      updatedAt: now,
    };
  });

export const revokeDocumentShareFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof documentIdSchema>) =>
    documentIdSchema.parse(input),
  )
  .handler(async ({ data }): Promise<{ readonly success: true }> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    await assertDocumentOwnership(db, data.documentId, currentUser.id);

    // Hard-delete share record so the revoked token can never be accidentally reactivated
    await db
      .delete(documentShares)
      .where(
        and(
          eq(documentShares.documentId, data.documentId),
          eq(documentShares.userId, currentUser.id),
        ),
      );

    return { success: true };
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

    const token = data.token.trim();
    if (!SHARE_TOKEN_REGEX.test(token)) {
      return null;
    }

    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    const rows = await db
      .select({
        title: markdownDocuments.title,
        rawContent: markdownDocuments.rawContent,
        updatedAt: markdownDocuments.updatedAt,
        sharedAt: documentShares.createdAt,
        expiresAt: documentShares.expiresAt,
        isActive: documentShares.isActive,
      })
      .from(documentShares)
      .innerJoin(
        markdownDocuments,
        eq(documentShares.documentId, markdownDocuments.id),
      )
      .where(
        and(
          eq(documentShares.shareToken, token),
          eq(documentShares.isActive, true),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row || !row.isActive || isExpired(row.expiresAt)) {
      return null;
    }

    return {
      title: row.title,
      rawContent: row.rawContent,
      updatedAt: row.updatedAt,
      sharedAt: row.sharedAt,
      expiresAt: row.expiresAt,
    };
  });
