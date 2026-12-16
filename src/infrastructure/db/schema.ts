import {
  sqliteTable,
  text,
  integer,
  index,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';
import type { ApiTokenScope } from '../../domain/entities/api-token';
import type { FrontmatterData, JsonValue } from '../../domain/entities/document';
import type { ViewMode } from '../../domain/entities/ui';

export type { ApiTokenScope, FrontmatterData, JsonValue, ViewMode };

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }),
  updatedAt: integer('updated_at', { mode: 'timestamp' }),
});

export const folders = sqliteTable(
  'folders',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    parentId: text('parent_id').references((): AnySQLiteColumn => folders.id, {
      onDelete: 'set null',
    }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('idx_folders_user_id').on(table.userId),
    index('idx_folders_parent_id').on(table.parentId),
  ],
);

export const markdownDocuments = sqliteTable(
  'markdown_documents',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    folderId: text('folder_id').references(() => folders.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    frontmatter: text('frontmatter', { mode: 'json' })
      .$type<FrontmatterData>()
      .notNull(),
    rawContent: text('raw_content').notNull(),
    bodyContent: text('body_content').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('idx_markdown_documents_user_id').on(table.userId),
    index('idx_markdown_documents_folder_id').on(table.folderId),
  ],
);

export const documentShares = sqliteTable(
  'document_shares',
  {
    id: text('id').primaryKey(),
    documentId: text('document_id')
      .notNull()
      .unique()
      .references(() => markdownDocuments.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    shareToken: text('share_token').notNull().unique(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    allowDownload: integer('allow_download', { mode: 'boolean' }).notNull().default(false),
    allowDownloadPdf: integer('allow_download_pdf', { mode: 'boolean' }).notNull().default(false),
    expiresAt: text('expires_at'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('idx_document_shares_token').on(table.shareToken),
    index('idx_document_shares_user_id').on(table.userId),
  ],
);

export const apiTokens = sqliteTable(
  'api_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    tokenPrefix: text('token_prefix').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    scopes: text('scopes', { mode: 'json' })
      .$type<ApiTokenScope[]>()
      .notNull(),
    expiresAt: text('expires_at'),
    lastUsedAt: text('last_used_at'),
    revokedAt: text('revoked_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_api_tokens_user_id').on(table.userId),
    index('idx_api_tokens_token_hash').on(table.tokenHash),
  ],
);

export type UserEntity = typeof user.$inferSelect;
export type FolderEntity = typeof folders.$inferSelect;
export type MarkdownDocumentEntity = typeof markdownDocuments.$inferSelect;
export type DocumentShareEntity = typeof documentShares.$inferSelect;
export type ApiTokenEntity = typeof apiTokens.$inferSelect;
