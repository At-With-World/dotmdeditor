import { and, desc, eq } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type { MarkdownDocument } from '../../domain/entities/document';
import type { DocumentRepository } from '../../domain/repositories/document-repository';
import { markdownDocuments } from './schema';

export function createD1DocumentRepository(
  db: DrizzleD1Database,
): DocumentRepository {
  return {
    async listByUser(userId) {
      return await db
        .select()
        .from(markdownDocuments)
        .where(eq(markdownDocuments.userId, userId))
        .orderBy(desc(markdownDocuments.updatedAt));
    },

    async findByIdForUser(id, userId) {
      const rows = await db
        .select()
        .from(markdownDocuments)
        .where(
          and(
            eq(markdownDocuments.id, id),
            eq(markdownDocuments.userId, userId),
          ),
        )
        .limit(1);
      return rows[0] ?? null;
    },

    async existsForUser(id, userId) {
      const rows = await db
        .select({ id: markdownDocuments.id })
        .from(markdownDocuments)
        .where(
          and(
            eq(markdownDocuments.id, id),
            eq(markdownDocuments.userId, userId),
          ),
        )
        .limit(1);
      return rows.length > 0;
    },

    async create(doc: MarkdownDocument) {
      await db.insert(markdownDocuments).values(doc);
    },

    async updateContent(params) {
      await db
        .update(markdownDocuments)
        .set({
          title: params.title,
          frontmatter: params.frontmatter,
          rawContent: params.rawContent,
          bodyContent: params.bodyContent,
          updatedAt: params.updatedAt,
        })
        .where(
          and(
            eq(markdownDocuments.id, params.id),
            eq(markdownDocuments.userId, params.userId),
          ),
        );
    },

    async updateTitle(params) {
      await db
        .update(markdownDocuments)
        .set({
          title: params.title,
          updatedAt: params.updatedAt,
        })
        .where(
          and(
            eq(markdownDocuments.id, params.id),
            eq(markdownDocuments.userId, params.userId),
          ),
        );
    },

    async updateFolder(params) {
      await db
        .update(markdownDocuments)
        .set({
          folderId: params.folderId,
          updatedAt: params.updatedAt,
        })
        .where(
          and(
            eq(markdownDocuments.id, params.id),
            eq(markdownDocuments.userId, params.userId),
          ),
        );
    },

    async reparentDocumentsInFolder(params) {
      await db
        .update(markdownDocuments)
        .set({
          folderId: params.toFolderId,
          updatedAt: params.updatedAt,
        })
        .where(
          and(
            eq(markdownDocuments.folderId, params.fromFolderId),
            eq(markdownDocuments.userId, params.userId),
          ),
        );
    },

    async deleteForUser(id, userId) {
      await db
        .delete(markdownDocuments)
        .where(
          and(
            eq(markdownDocuments.id, id),
            eq(markdownDocuments.userId, userId),
          ),
        );
    },
  };
}
