import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { drizzle } from 'drizzle-orm/d1';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  folders,
  markdownDocuments,
  type MarkdownDocumentEntity,
} from '../shared/db/schema';
import type { UserSession } from '../shared/types';
import { createAuth, getWorkerEnv } from './auth';
import { parseFrontmatter } from '../lib/markdown';

async function requireSession(): Promise<UserSession> {
  const auth = createAuth();
  const headers = getRequestHeaders();
  const result = await auth.api.getSession({ headers });

  if (!result?.user) {
    throw new Error('Unauthorized: please sign in to access your documents.');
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

export const getSessionFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<UserSession | null> => {
    try {
      const auth = createAuth();
      const headers = getRequestHeaders();
      const result = await auth.api.getSession({ headers });

      if (!result?.user) {
        return null;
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
    } catch {
      return null;
    }
  },
);

export const getDocumentsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<MarkdownDocumentEntity[]> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    return await db
      .select()
      .from(markdownDocuments)
      .where(eq(markdownDocuments.userId, currentUser.id))
      .orderBy(desc(markdownDocuments.updatedAt));
  },
);

const docIdSchema = z.object({
  id: z.string().min(1),
});

export const getDocumentByIdFn = createServerFn({ method: 'GET' })
  .validator((input: z.infer<typeof docIdSchema>) => docIdSchema.parse(input))
  .handler(async ({ data }): Promise<MarkdownDocumentEntity | null> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    const rows = await db
      .select()
      .from(markdownDocuments)
      .where(
        and(
          eq(markdownDocuments.id, data.id),
          eq(markdownDocuments.userId, currentUser.id),
        ),
      )
      .limit(1);

    return rows[0] ?? null;
  });

const createDocumentSchema = z.object({
  id: z.string().min(1).optional(),
  folderId: z.string().min(1).nullable().optional(),
  title: z.string().min(1).max(200),
  rawContent: z.string(),
});

export const createDocumentFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof createDocumentSchema>) =>
    createDocumentSchema.parse(input),
  )
  .handler(async ({ data }): Promise<MarkdownDocumentEntity> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    const folderId = data.folderId ?? null;
    if (folderId) {
      const targetFolder = await db
        .select({ id: folders.id })
        .from(folders)
        .where(and(eq(folders.id, folderId), eq(folders.userId, currentUser.id)))
        .limit(1);
      if (targetFolder.length === 0) {
        throw new Error('Target folder not found.');
      }
    }

    const now = new Date().toISOString();
    const parsed = parseFrontmatter(data.rawContent);
    const id = data.id ?? crypto.randomUUID();

    const newDoc: MarkdownDocumentEntity = {
      id,
      userId: currentUser.id,
      folderId,
      title: data.title.trim() || 'Untitled Document',
      frontmatter: parsed.frontmatter,
      rawContent: data.rawContent,
      bodyContent: parsed.bodyContent,
      createdAt: now,
      updatedAt: now,
    };

    await db.insert(markdownDocuments).values(newDoc);
    return newDoc;
  });

const saveDocumentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  rawContent: z.string(),
});

export const saveDocumentFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof saveDocumentSchema>) =>
    saveDocumentSchema.parse(input),
  )
  .handler(async ({ data }): Promise<{ readonly success: true; readonly updatedAt: string }> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    const now = new Date().toISOString();
    const parsed = parseFrontmatter(data.rawContent);

    const existing = await db
      .select({ id: markdownDocuments.id })
      .from(markdownDocuments)
      .where(
        and(
          eq(markdownDocuments.id, data.id),
          eq(markdownDocuments.userId, currentUser.id),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(markdownDocuments)
        .set({
          title: data.title.trim() || 'Untitled Document',
          frontmatter: parsed.frontmatter,
          rawContent: data.rawContent,
          bodyContent: parsed.bodyContent,
          updatedAt: now,
        })
        .where(
          and(
            eq(markdownDocuments.id, data.id),
            eq(markdownDocuments.userId, currentUser.id),
          ),
        );
    } else {
      await db.insert(markdownDocuments).values({
        id: data.id,
        userId: currentUser.id,
        folderId: null,
        title: data.title.trim() || 'Untitled Document',
        frontmatter: parsed.frontmatter,
        rawContent: data.rawContent,
        bodyContent: parsed.bodyContent,
        createdAt: now,
        updatedAt: now,
      });
    }

    return { success: true, updatedAt: now };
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
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);
    const now = new Date().toISOString();

    await db
      .update(markdownDocuments)
      .set({
        title: data.title.trim() || 'Untitled Document',
        updatedAt: now,
      })
      .where(
        and(
          eq(markdownDocuments.id, data.id),
          eq(markdownDocuments.userId, currentUser.id),
        ),
      );

    return { success: true, updatedAt: now };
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
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    if (data.folderId) {
      const targetFolder = await db
        .select({ id: folders.id })
        .from(folders)
        .where(and(eq(folders.id, data.folderId), eq(folders.userId, currentUser.id)))
        .limit(1);
      if (targetFolder.length === 0) {
        throw new Error('Target folder not found.');
      }
    }

    const now = new Date().toISOString();
    await db
      .update(markdownDocuments)
      .set({
        folderId: data.folderId,
        updatedAt: now,
      })
      .where(
        and(
          eq(markdownDocuments.id, data.id),
          eq(markdownDocuments.userId, currentUser.id),
        ),
      );

    return { success: true, updatedAt: now };
  });

export const deleteDocumentFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof docIdSchema>) => docIdSchema.parse(input))
  .handler(async ({ data }): Promise<{ readonly success: true }> => {
    const currentUser = await requireSession();
    const { DB } = getWorkerEnv();
    const db = drizzle(DB);

    await db
      .delete(markdownDocuments)
      .where(
        and(
          eq(markdownDocuments.id, data.id),
          eq(markdownDocuments.userId, currentUser.id),
        ),
      );

    return { success: true };
  });
