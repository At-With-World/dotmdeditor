import { and, desc, eq, isNull } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type {
  ApiTokenRecord,
  ApiTokenScope,
} from '../../domain/entities/api-token';
import type { ApiTokenRepository } from '../../domain/repositories/api-token-repository';
import { apiTokens } from './schema';

function mapRow(row: typeof apiTokens.$inferSelect): ApiTokenRecord {
  const scopes: ApiTokenScope[] = Array.isArray(row.scopes) ? row.scopes : [];
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    tokenPrefix: row.tokenPrefix,
    tokenHash: row.tokenHash,
    scopes,
    expiresAt: row.expiresAt ?? null,
    lastUsedAt: row.lastUsedAt ?? null,
    revokedAt: row.revokedAt ?? null,
    createdAt: row.createdAt,
  };
}

export function createD1ApiTokenRepository(
  db: DrizzleD1Database,
): ApiTokenRepository {
  return {
    async listByUser(userId) {
      const rows = await db
        .select()
        .from(apiTokens)
        .where(eq(apiTokens.userId, userId))
        .orderBy(desc(apiTokens.createdAt));
      return rows.map(mapRow);
    },

    async findByTokenHash(tokenHash) {
      const rows = await db
        .select()
        .from(apiTokens)
        .where(eq(apiTokens.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ? mapRow(rows[0]) : null;
    },

    async create(record: ApiTokenRecord) {
      await db.insert(apiTokens).values({
        id: record.id,
        userId: record.userId,
        name: record.name,
        tokenPrefix: record.tokenPrefix,
        tokenHash: record.tokenHash,
        scopes: [...record.scopes],
        expiresAt: record.expiresAt,
        lastUsedAt: record.lastUsedAt,
        revokedAt: record.revokedAt,
        createdAt: record.createdAt,
      });
    },

    async touchLastUsed(params) {
      await db
        .update(apiTokens)
        .set({ lastUsedAt: params.lastUsedAt })
        .where(eq(apiTokens.id, params.id));
    },

    async revokeForUser(params) {
      const existing = await db
        .select({ id: apiTokens.id })
        .from(apiTokens)
        .where(
          and(
            eq(apiTokens.id, params.id),
            eq(apiTokens.userId, params.userId),
            isNull(apiTokens.revokedAt),
          ),
        )
        .limit(1);

      if (!existing[0]) {
        return false;
      }

      await db
        .update(apiTokens)
        .set({ revokedAt: params.revokedAt })
        .where(
          and(
            eq(apiTokens.id, params.id),
            eq(apiTokens.userId, params.userId),
          ),
        );
      return true;
    },
  };
}
