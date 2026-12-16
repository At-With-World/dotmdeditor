import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type { MarkdownDocument } from '../../domain/entities/document';
import type {
  DocumentMetadata,
  DocumentRepository,
} from '../../domain/repositories/document-repository';
import { markdownDocuments } from './schema';

function escapeSqlLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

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

    async listMetadataByUser(params): Promise<DocumentMetadata[]> {
      const conditions = [eq(markdownDocuments.userId, params.userId)];
      if (params.folderId === null) {
        conditions.push(isNull(markdownDocuments.folderId));
      } else if (typeof params.folderId === 'string') {
        conditions.push(eq(markdownDocuments.folderId, params.folderId));
      }

      const baseQuery = db
        .select({
          id: markdownDocuments.id,
          userId: markdownDocuments.userId,
          folderId: markdownDocuments.folderId,
          title: markdownDocuments.title,
          frontmatter: markdownDocuments.frontmatter,
          createdAt: markdownDocuments.createdAt,
          updatedAt: markdownDocuments.updatedAt,
        })
        .from(markdownDocuments)
        .where(and(...conditions))
        .orderBy(desc(markdownDocuments.updatedAt));

      if (params.limit !== undefined) {
        return await baseQuery.limit(params.limit);
      }
      return await baseQuery;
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

    async findByFolderAndTitle(params) {
      const folderCond =
        params.folderId === null
          ? isNull(markdownDocuments.folderId)
          : eq(markdownDocuments.folderId, params.folderId);

      const rows = await db
        .select()
        .from(markdownDocuments)
        .where(
          and(
            eq(markdownDocuments.userId, params.userId),
            folderCond,
            sql`lower(${markdownDocuments.title}) = lower(${params.title})`,
          ),
        )
        .limit(1);
      return rows[0] ?? null;
    },

    async searchByUser(params) {
      if (params.folderIds !== undefined && params.folderIds.length === 0) {
        return [];
      }

      const pattern = `%${escapeSqlLikePattern(params.query.toLowerCase())}%`;
      const conditions = [
        eq(markdownDocuments.userId, params.userId),
        or(
          sql`lower(${markdownDocuments.title}) LIKE ${pattern} ESCAPE '\\'`,
          sql`lower(${markdownDocuments.bodyContent}) LIKE ${pattern} ESCAPE '\\'`,
          sql`lower(${markdownDocuments.frontmatter}) LIKE ${pattern} ESCAPE '\\'`,
        ),
      ];

      if (params.folderIds !== undefined) {
        conditions.push(inArray(markdownDocuments.folderId, [...params.folderIds]));
      }

      return await db
        .select()
        .from(markdownDocuments)
        .where(and(...conditions))
        .orderBy(desc(markdownDocuments.updatedAt))
        .limit(params.limit);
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
