import { and, eq } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type { DocumentShareRecord } from '../../domain/entities/share';
import type { ShareRepository } from '../../domain/repositories/share-repository';
import { documentShares, markdownDocuments } from './schema';

export function createD1ShareRepository(
  db: DrizzleD1Database,
): ShareRepository {
  return {
    async listActiveByUser(userId) {
      return await db
        .select({
          documentId: documentShares.documentId,
          isActive: documentShares.isActive,
          expiresAt: documentShares.expiresAt,
        })
        .from(documentShares)
        .where(
          and(
            eq(documentShares.userId, userId),
            eq(documentShares.isActive, true),
          ),
        );
    },

    async findByDocumentForUser(documentId, userId) {
      const rows = await db
        .select()
        .from(documentShares)
        .where(
          and(
            eq(documentShares.documentId, documentId),
            eq(documentShares.userId, userId),
          ),
        )
        .limit(1);
      return rows[0] ?? null;
    },

    async findActiveByDocumentForUser(documentId, userId) {
      const rows = await db
        .select()
        .from(documentShares)
        .where(
          and(
            eq(documentShares.documentId, documentId),
            eq(documentShares.userId, userId),
            eq(documentShares.isActive, true),
          ),
        )
        .limit(1);
      return rows[0] ?? null;
    },

    async create(record: DocumentShareRecord) {
      await db.insert(documentShares).values(record);
    },

    async updateExpiry(params) {
      await db
        .update(documentShares)
        .set({
          expiresAt: params.expiresAt,
          updatedAt: params.updatedAt,
        })
        .where(
          and(
            eq(documentShares.id, params.id),
            eq(documentShares.userId, params.userId),
          ),
        );
    },

    async updateAllowDownload(params) {
      await db
        .update(documentShares)
        .set({
          allowDownload: params.allowDownload,
          updatedAt: params.updatedAt,
        })
        .where(
          and(
            eq(documentShares.id, params.id),
            eq(documentShares.userId, params.userId),
          ),
        );
    },

    async updateAllowDownloadPdf(params) {
      await db
        .update(documentShares)
        .set({
          allowDownloadPdf: params.allowDownloadPdf,
          updatedAt: params.updatedAt,
        })
        .where(
          and(
            eq(documentShares.id, params.id),
            eq(documentShares.userId, params.userId),
          ),
        );
    },

    async updateToken(params) {
      await db
        .update(documentShares)
        .set({
          shareToken: params.shareToken,
          updatedAt: params.updatedAt,
        })
        .where(
          and(
            eq(documentShares.id, params.id),
            eq(documentShares.userId, params.userId),
          ),
        );
    },

    async deleteByIdForUser(id, userId) {
      await db
        .delete(documentShares)
        .where(and(eq(documentShares.id, id), eq(documentShares.userId, userId)));
    },

    async deleteByDocumentForUser(documentId, userId) {
      await db
        .delete(documentShares)
        .where(
          and(
            eq(documentShares.documentId, documentId),
            eq(documentShares.userId, userId),
          ),
        );
    },

    async findPublicDocumentByToken(token) {
      const rows = await db
        .select({
          title: markdownDocuments.title,
          rawContent: markdownDocuments.rawContent,
          updatedAt: markdownDocuments.updatedAt,
          sharedAt: documentShares.createdAt,
          expiresAt: documentShares.expiresAt,
          allowDownload: documentShares.allowDownload,
          allowDownloadPdf: documentShares.allowDownloadPdf,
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
      if (!row) return null;

      return {
        isActive: row.isActive,
        document: {
          title: row.title,
          rawContent: row.rawContent,
          updatedAt: row.updatedAt,
          sharedAt: row.sharedAt,
          expiresAt: row.expiresAt,
          allowDownload: row.allowDownload,
          allowDownloadPdf: row.allowDownloadPdf,
        },
      };
    },
  };
}
