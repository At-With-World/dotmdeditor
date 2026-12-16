import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ApiTokenRecord } from '../../domain/entities/api-token.ts';
import type { MarkdownDocument } from '../../domain/entities/document.ts';
import type { Folder } from '../../domain/entities/folder.ts';
import type { DocumentShareRecord } from '../../domain/entities/share.ts';
import type { ApiTokenRepository } from '../../domain/repositories/api-token-repository.ts';
import type { DocumentRepository } from '../../domain/repositories/document-repository.ts';
import type { FolderRepository } from '../../domain/repositories/folder-repository.ts';
import type {
  Clock,
  IdGenerator,
  SecretHasher,
  TokenGenerator,
} from '../../domain/repositories/ports.ts';
import type { ShareRepository } from '../../domain/repositories/share-repository.ts';
import { createApiTokenUseCases } from '../api-tokens/api-token.use-cases.ts';
import { createDocumentUseCases } from '../documents/document.use-cases.ts';
import { createFolderUseCases } from '../folders/folder.use-cases.ts';
import { createImportUseCases } from '../imports/import.use-cases.ts';
import { createMcpUseCases } from '../mcp/mcp.use-cases.ts';
import { createShareUseCases } from '../shares/share.use-cases.ts';

function createInMemoryEnv() {
  const docs = new Map<string, MarkdownDocument>();
  const folders = new Map<string, Folder>();
  const shares = new Map<string, DocumentShareRecord>();
  const apiTokens = new Map<string, ApiTokenRecord>();
  let idCounter = 1;
  let tokenCounter = 1;
  let apiTokenCounter = 1;
  let touchLastUsedCount = 0;
  let nowMs = Date.parse('2026-06-01T12:00:00.000Z');

  const clock: Clock = {
    nowMs: () => nowMs,
    nowIso: () => new Date(nowMs).toISOString(),
  };
  const advanceMs = (ms: number) => {
    nowMs += ms;
  };
  const idGenerator: IdGenerator = { nextId: () => `id-${idCounter++}` };
  const tokenGenerator: TokenGenerator = {
    generateShareToken: () => `token_${String(tokenCounter++).padStart(26, '0')}`,
    generateApiToken: () => `dmd_${String(apiTokenCounter++).padStart(28, 'a')}`,
  };
  const secretHasher: SecretHasher = {
    async sha256Hex(value: string) {
      return `sha256:${value}`;
    },
  };

  const documentRepo: DocumentRepository = {
    async listByUser(userId) {
      return [...docs.values()]
        .filter((d) => d.userId === userId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async listMetadataByUser(params) {
      let rows = [...docs.values()]
        .filter((d) => d.userId === params.userId)
        .filter((d) =>
          params.folderId !== undefined ? d.folderId === params.folderId : true,
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      if (params.limit !== undefined) {
        rows = rows.slice(0, params.limit);
      }
      return rows.map(({ id, userId, folderId, title, frontmatter, createdAt, updatedAt }) => ({
        id,
        userId,
        folderId,
        title,
        frontmatter,
        createdAt,
        updatedAt,
      }));
    },
    async findByIdForUser(id, userId) {
      const d = docs.get(id);
      return d && d.userId === userId ? d : null;
    },
    async findByFolderAndTitle(params) {
      const lowerTitle = params.title.toLowerCase();
      return (
        [...docs.values()].find(
          (d) =>
            d.userId === params.userId &&
            d.folderId === params.folderId &&
            d.title.toLowerCase() === lowerTitle,
        ) ?? null
      );
    },
    async searchByUser(params) {
      if (params.folderIds !== undefined && params.folderIds.length === 0) {
        return [];
      }
      const queryLower = params.query.toLowerCase();
      const folderSet = params.folderIds ? new Set(params.folderIds) : null;
      return [...docs.values()]
        .filter((d) => {
          if (d.userId !== params.userId) return false;
          if (folderSet && (!d.folderId || !folderSet.has(d.folderId))) {
            return false;
          }
          return (
            d.title.toLowerCase().includes(queryLower) ||
            d.bodyContent.toLowerCase().includes(queryLower) ||
            JSON.stringify(d.frontmatter).toLowerCase().includes(queryLower)
          );
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, params.limit);
    },
    async existsForUser(id, userId) {
      const d = docs.get(id);
      return Boolean(d && d.userId === userId);
    },
    async create(doc) {
      docs.set(doc.id, doc);
    },
    async updateContent(p) {
      const d = docs.get(p.id);
      if (d && d.userId === p.userId) {
        docs.set(p.id, { ...d, ...p });
      }
    },
    async updateTitle(p) {
      const d = docs.get(p.id);
      if (d && d.userId === p.userId) {
        docs.set(p.id, { ...d, title: p.title, updatedAt: p.updatedAt });
      }
    },
    async updateFolder(p) {
      const d = docs.get(p.id);
      if (d && d.userId === p.userId) {
        docs.set(p.id, { ...d, folderId: p.folderId, updatedAt: p.updatedAt });
      }
    },
    async reparentDocumentsInFolder(p) {
      for (const [id, d] of docs.entries()) {
        if (d.userId === p.userId && d.folderId === p.fromFolderId) {
          docs.set(id, { ...d, folderId: p.toFolderId, updatedAt: p.updatedAt });
        }
      }
    },
    async deleteForUser(id, userId) {
      const d = docs.get(id);
      if (d && d.userId === userId) docs.delete(id);
    },
  };

  const folderRepo: FolderRepository = {
    async listByUser(userId) {
      return [...folders.values()].filter((f) => f.userId === userId);
    },
    async findByIdForUser(id, userId) {
      const f = folders.get(id);
      return f && f.userId === userId ? f : null;
    },
    async existsForUser(id, userId) {
      const f = folders.get(id);
      return Boolean(f && f.userId === userId);
    },
    async create(folder) {
      folders.set(folder.id, folder);
    },
    async updateName(p) {
      const f = folders.get(p.id);
      if (f && f.userId === p.userId) {
        folders.set(p.id, { ...f, name: p.name, updatedAt: p.updatedAt });
      }
    },
    async updateParent(p) {
      const f = folders.get(p.id);
      if (f && f.userId === p.userId) {
        folders.set(p.id, { ...f, parentId: p.parentId, updatedAt: p.updatedAt });
      }
    },
    async reparentChildFolders(p) {
      for (const [id, f] of folders.entries()) {
        if (f.userId === p.userId && f.parentId === p.fromParentId) {
          folders.set(id, { ...f, parentId: p.toParentId, updatedAt: p.updatedAt });
        }
      }
    },
    async deleteForUser(id, userId) {
      const f = folders.get(id);
      if (f && f.userId === userId) folders.delete(id);
    },
  };

  const shareRepo: ShareRepository = {
    async listActiveByUser(userId) {
      return [...shares.values()]
        .filter((s) => s.userId === userId && s.isActive)
        .map((s) => ({
          documentId: s.documentId,
          isActive: s.isActive,
          expiresAt: s.expiresAt,
        }));
    },
    async findByDocumentForUser(documentId, userId) {
      return (
        [...shares.values()].find(
          (s) => s.documentId === documentId && s.userId === userId,
        ) ?? null
      );
    },
    async findActiveByDocumentForUser(documentId, userId) {
      return (
        [...shares.values()].find(
          (s) => s.documentId === documentId && s.userId === userId && s.isActive,
        ) ?? null
      );
    },
    async create(record) {
      shares.set(record.id, record);
    },
    async updateExpiry(p) {
      const s = shares.get(p.id);
      if (s && s.userId === p.userId) {
        shares.set(p.id, { ...s, expiresAt: p.expiresAt, updatedAt: p.updatedAt });
      }
    },
    async updateAllowDownload(p) {
      const s = shares.get(p.id);
      if (s && s.userId === p.userId) {
        shares.set(p.id, {
          ...s,
          allowDownload: p.allowDownload,
          updatedAt: p.updatedAt,
        });
      }
    },
    async updateAllowDownloadPdf(p) {
      const s = shares.get(p.id);
      if (s && s.userId === p.userId) {
        shares.set(p.id, {
          ...s,
          allowDownloadPdf: p.allowDownloadPdf,
          updatedAt: p.updatedAt,
        });
      }
    },
    async updateToken(p) {
      const s = shares.get(p.id);
      if (s && s.userId === p.userId) {
        shares.set(p.id, { ...s, shareToken: p.shareToken, updatedAt: p.updatedAt });
      }
    },
    async deleteByIdForUser(id, userId) {
      const s = shares.get(id);
      if (s && s.userId === userId) shares.delete(id);
    },
    async deleteByDocumentForUser(documentId, userId) {
      for (const [id, s] of shares.entries()) {
        if (s.documentId === documentId && s.userId === userId) {
          shares.delete(id);
        }
      }
    },
    async findPublicDocumentByToken(token) {
      const s = [...shares.values()].find((r) => r.shareToken === token && r.isActive);
      if (!s) return null;
      const doc = docs.get(s.documentId);
      if (!doc) return null;
      return {
        isActive: s.isActive,
        document: {
          title: doc.title,
          rawContent: doc.rawContent,
          updatedAt: doc.updatedAt,
          sharedAt: s.createdAt,
          expiresAt: s.expiresAt,
          allowDownload: s.allowDownload,
          allowDownloadPdf: s.allowDownloadPdf,
        },
      };
    },
  };

  const apiTokenRepo: ApiTokenRepository = {
    async listByUser(userId) {
      return [...apiTokens.values()]
        .filter((t) => t.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async findByTokenHash(tokenHash) {
      return [...apiTokens.values()].find((t) => t.tokenHash === tokenHash) ?? null;
    },
    async create(record) {
      apiTokens.set(record.id, record);
    },
    async touchLastUsed(p) {
      touchLastUsedCount += 1;
      const t = apiTokens.get(p.id);
      if (t) apiTokens.set(p.id, { ...t, lastUsedAt: p.lastUsedAt });
    },
    async revokeForUser(p) {
      const t = apiTokens.get(p.id);
      if (!t || t.userId !== p.userId || t.revokedAt !== null) return false;
      apiTokens.set(p.id, { ...t, revokedAt: p.revokedAt });
      return true;
    },
  };

  return {
    advanceMs,
    getTouchLastUsedCount: () => touchLastUsedCount,
    documents: createDocumentUseCases({ documentRepo, folderRepo, idGenerator, clock }),
    folders: createFolderUseCases({ folderRepo, documentRepo, idGenerator, clock }),
    imports: createImportUseCases({ documentRepo, folderRepo, idGenerator, clock }),
    shares: createShareUseCases({
      shareRepo,
      documentRepo,
      tokenGenerator,
      idGenerator,
      clock,
    }),
    apiTokens: createApiTokenUseCases({
      apiTokenRepo,
      tokenGenerator,
      secretHasher,
      idGenerator,
      clock,
    }),
    mcp: createMcpUseCases({
      documentRepo,
      folderRepo,
      shareRepo,
      tokenGenerator,
      idGenerator,
      clock,
    }),
  };
}

describe('Application Use Cases (Clean Architecture, in-memory ports)', () => {
  it('prevents folder cycles and reparents children on delete', async () => {
    const env = createInMemoryEnv();
    const root = await env.folders.createFolder('u1', { name: 'Root' });
    const child = await env.folders.createFolder('u1', { name: 'Child', parentId: root.id });
    const grand = await env.folders.createFolder('u1', { name: 'Grand', parentId: child.id });
    const doc = await env.documents.createDocument('u1', {
      folderId: child.id,
      title: 'Note',
      rawContent: 'Hello',
    });

    await assert.rejects(
      () => env.folders.moveFolder('u1', { id: root.id, parentId: grand.id }),
      /subfolders/,
    );

    const res = await env.folders.deleteFolder('u1', child.id);
    assert.equal(res.movedToParentId, root.id);

    const updatedDoc = await env.documents.getDocumentById('u1', doc.id);
    assert.equal(updatedDoc?.folderId, root.id);

    const remainingFolders = await env.folders.listFolders('u1');
    const updatedGrand = remainingFolders.find((f) => f.id === grand.id);
    assert.equal(updatedGrand?.parentId, root.id);
  });

  it('enforces share expiry, rotation, and ownership isolation', async () => {
    const env = createInMemoryEnv();
    const doc = await env.documents.createDocument('u1', {
      title: 'Secret',
      rawContent: '---\ntags: [a]\n---\nBody',
    });

    // Another user cannot share u1's document
    await assert.rejects(
      () => env.shares.enableDocumentShare('u2', { documentId: doc.id, expiry: '24h' }),
      /permission/,
    );

    const share = await env.shares.enableDocumentShare('u1', {
      documentId: doc.id,
      expiry: '24h',
    });
    const publicDoc = await env.shares.getPublicDocumentByToken(share.shareToken);
    assert.equal(publicDoc?.title, 'Secret');

    // Rotate invalidates old token
    const rotated = await env.shares.regenerateShareToken('u1', doc.id);
    assert.notEqual(rotated.shareToken, share.shareToken);
    assert.equal(await env.shares.getPublicDocumentByToken(share.shareToken), null);
    assert.equal((await env.shares.getPublicDocumentByToken(rotated.shareToken))?.title, 'Secret');

    // Advance 25 hours -> link expires and cleans up
    env.advanceMs(25 * 60 * 60 * 1000);
    assert.equal(await env.shares.getPublicDocumentByToken(rotated.shareToken), null);
    // Expired share cannot be resurrected or mutated without re-enabling
    await assert.rejects(
      () => env.shares.updateShareExpiry('u1', { documentId: doc.id, expiry: 'never' }),
      /not active/,
    );
    assert.equal(await env.shares.getPublicDocumentByToken(rotated.shareToken), null);
    assert.equal(await env.shares.getDocumentShare('u1', doc.id), null);
  });

  it('manages independent .md and .pdf download permissions on public links', async () => {
    const env = createInMemoryEnv();
    const doc = await env.documents.createDocument('u1', {
      title: 'Guide',
      rawContent: '# Guide\n\nContent',
    });

    const share = await env.shares.enableDocumentShare('u1', {
      documentId: doc.id,
      expiry: 'never',
      allowDownload: false,
      allowDownloadPdf: true,
    });
    assert.equal(share.allowDownload, false);
    assert.equal(share.allowDownloadPdf, true);

    let publicDoc = await env.shares.getPublicDocumentByToken(share.shareToken);
    assert.equal(publicDoc?.allowDownload, false);
    assert.equal(publicDoc?.allowDownloadPdf, true);

    const updatedMd = await env.shares.updateShareAllowDownload('u1', {
      documentId: doc.id,
      allowDownload: true,
    });
    assert.equal(updatedMd.allowDownload, true);
    assert.equal(updatedMd.allowDownloadPdf, true);

    const updatedPdf = await env.shares.updateShareAllowDownloadPdf('u1', {
      documentId: doc.id,
      allowDownloadPdf: false,
    });
    assert.equal(updatedPdf.allowDownload, true);
    assert.equal(updatedPdf.allowDownloadPdf, false);

    publicDoc = await env.shares.getPublicDocumentByToken(share.shareToken);
    assert.equal(publicDoc?.allowDownload, true);
    assert.equal(publicDoc?.allowDownloadPdf, false);
  });

  it('rejects saveDocument for missing or foreign document IDs instead of creating', async () => {
    const env = createInMemoryEnv();
    const doc = await env.documents.createDocument('u1', {
      title: 'Private',
      rawContent: 'Secret body',
    });

    await assert.rejects(
      () =>
        env.documents.saveDocument('u2', {
          id: doc.id,
          title: 'Overwritten',
          rawContent: 'Tampered',
        }),
      /Document not found/,
    );

    await assert.rejects(
      () =>
        env.documents.saveDocument('u1', {
          id: 'non-existent-id',
          title: 'Ghost',
          rawContent: 'Should not upsert',
        }),
      /Document not found/,
    );

    const original = await env.documents.getDocumentById('u1', doc.id);
    assert.equal(original?.title, 'Private');
    assert.equal(original?.rawContent, 'Secret body');
  });

  it('enforces folder nesting depth and folder creation limits during import', async () => {
    const env = createInMemoryEnv();
    const tooDeep = Array.from({ length: 25 }, (_, i) => `lvl${i}`).join('/');

    await assert.rejects(
      () =>
        env.imports.importWorkspace('u1', {
          targetFolderId: null,
          folders: [tooDeep],
          documents: [],
        }),
      /nesting depth/,
    );

    // Paths with traversal segments are ignored and placed at target folder
    const res = await env.imports.importWorkspace('u1', {
      targetFolderId: null,
      folders: ['../escape'],
      documents: [{ folderPath: '../escape', title: 'Safe', rawContent: '# Safe' }],
    });
    assert.equal(res.createdFolders.length, 0);
    assert.equal(res.createdDocuments[0]?.folderId, null);
  });

  it('strips prototype-polluting keys from YAML frontmatter', async () => {
    const env = createInMemoryEnv();
    const doc = await env.documents.createDocument('u1', {
      title: 'Proto test',
      rawContent: '---\ntitle: Ok\n__proto__:\n  polluted: true\nconstructor: bad\n---\nBody',
    });

    assert.equal(doc.frontmatter.title, 'Ok');
    assert.equal(Object.prototype.hasOwnProperty.call(doc.frontmatter, '__proto__'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(doc.frontmatter, 'constructor'), false);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
  });

  it('imports nested folder structure and documents while reusing existing folders', async () => {
    const env = createInMemoryEnv();
    const existingRoot = await env.folders.createFolder('u1', { name: 'Docs' });

    const result = await env.imports.importWorkspace('u1', {
      targetFolderId: null,
      folders: ['Docs', 'Docs/Guides', 'EmptyFolder'],
      documents: [
        {
          folderPath: 'Docs/Guides',
          title: 'Intro',
          rawContent: '---\ntags: [guide]\n---\nWelcome!',
        },
        {
          folderPath: null,
          title: 'Standalone',
          rawContent: '# Standalone',
        },
      ],
    });

    assert.equal(result.reusedFolderCount, 1);
    assert.equal(result.createdFolders.length, 2);
    assert.equal(result.createdDocuments.length, 2);
    assert.equal(result.skippedDuplicateDocumentCount, 0);

    // Re-importing the exact same payload (e.g. after an interrupted batch retry) skips duplicates
    const retryResult = await env.imports.importWorkspace('u1', {
      targetFolderId: null,
      folders: ['Docs', 'Docs/Guides', 'EmptyFolder'],
      documents: [
        {
          folderPath: 'Docs/Guides',
          title: 'Intro',
          rawContent: '---\ntags: [guide]\n---\nWelcome!',
        },
        {
          folderPath: null,
          title: 'Standalone',
          rawContent: '# Standalone',
        },
      ],
    });
    assert.equal(retryResult.createdFolders.length, 0);
    assert.equal(retryResult.createdDocuments.length, 0);
    assert.equal(retryResult.skippedDuplicateDocumentCount, 2);

    const guidesFolder = result.createdFolders.find((f) => f.name === 'Guides');
    assert.equal(guidesFolder?.parentId, existingRoot.id);

    const introDoc = result.createdDocuments.find((d) => d.title === 'Intro');
    assert.equal(introDoc?.folderId, guidesFolder?.id);
    assert.deepEqual(introDoc?.frontmatter, { tags: ['guide'] });
    assert.equal(introDoc?.bodyContent, 'Welcome!');

    const standaloneDoc = result.createdDocuments.find((d) => d.title === 'Standalone');
    assert.equal(standaloneDoc?.folderId, null);

    await assert.rejects(
      () =>
        env.imports.importWorkspace('u2', {
          targetFolderId: existingRoot.id,
          folders: [],
          documents: [{ folderPath: null, title: 'Hack', rawContent: 'x' }],
        }),
      /Target folder not found/,
    );
  });

  it('creates, authenticates, expires, and revokes Personal Access Tokens', async () => {
    const env = createInMemoryEnv();

    const created = await env.apiTokens.createToken('u1', {
      name: 'Antigravity',
      scopes: ['docs:read', 'docs:write'],
      expiry: '30d',
    });

    assert.ok(created.plaintextToken.startsWith('dmd_'));
    assert.equal(created.token.name, 'Antigravity');
    assert.deepEqual(created.token.scopes, ['docs:read', 'docs:write']);
    assert.ok(created.token.expiresAt !== null);

    // Authenticates valid token & throttles lastUsedAt writes to once per 15 minutes
    const actor = await env.apiTokens.authenticateToken(created.plaintextToken);
    assert.equal(actor?.userId, 'u1');
    assert.deepEqual(actor?.scopes, ['docs:read', 'docs:write']);
    assert.equal(env.getTouchLastUsedCount(), 1);

    // Calling again 5 minutes later should NOT write lastUsedAt again
    env.advanceMs(5 * 60 * 1000);
    await env.apiTokens.authenticateToken(created.plaintextToken);
    assert.equal(env.getTouchLastUsedCount(), 1);

    // Calling again after 15+ minutes updates lastUsedAt
    env.advanceMs(11 * 60 * 1000);
    await env.apiTokens.authenticateToken(created.plaintextToken);
    assert.equal(env.getTouchLastUsedCount(), 2);

    // Rejects unknown token
    assert.equal(
      await env.apiTokens.authenticateToken('dmd_invalid_token_value_123456789'),
      null,
    );

    // Cross-user revoke fails
    await assert.rejects(
      () => env.apiTokens.revokeToken('u2', created.token.id),
      /not found/,
    );

    // Owner revoke succeeds and immediately invalidates token
    await env.apiTokens.revokeToken('u1', created.token.id);
    assert.equal(await env.apiTokens.authenticateToken(created.plaintextToken), null);

    // Expiry check
    const expiring = await env.apiTokens.createToken('u1', {
      name: 'Short-lived',
      scopes: ['docs:read'],
      expiry: '30d',
    });
    env.advanceMs(31 * 24 * 60 * 60 * 1000);
    assert.equal(await env.apiTokens.authenticateToken(expiring.plaintextToken), null);
  });

  it('handles MCP initialize, scope-filtered tools/list, upsert_document, append, search, and share', async () => {
    const env = createInMemoryEnv();
    const origin = 'https://dotmdeditor.atwithworld.com';

    const readOnlyActor = {
      userId: 'u1',
      tokenId: 't-ro',
      scopes: ['docs:read'] as const,
    };
    const fullActor = {
      userId: 'u1',
      tokenId: 't-rw',
      scopes: ['docs:read', 'docs:write', 'shares:write'] as const,
    };

    // initialize
    const initRes = await env.mcp.handleJsonRpcMessage(fullActor, origin, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26' },
    });
    assert.ok(initRes && 'result' in initRes);

    // notifications return null (HTTP 202)
    const notifRes = await env.mcp.handleJsonRpcMessage(fullActor, origin, {
      jsonrpc: '2.0',
      method: 'notifications/initialized',
    });
    assert.equal(notifRes, null);

    // Read-only token only sees docs:read tools and is blocked from create_document
    const roList = await env.mcp.handleJsonRpcMessage(readOnlyActor, origin, {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
    });
    assert.ok(roList && 'result' in roList);
    const roTools = (roList.result as { tools: Array<{ name: string }> }).tools.map(
      (t) => t.name,
    );
    assert.equal(roTools.includes('list_documents'), true);
    assert.equal(roTools.includes('create_document'), false);

    const deniedCall = await env.mcp.handleJsonRpcMessage(readOnlyActor, origin, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'create_document',
        arguments: { title: 'Blocked', rawContent: '# Nope' },
      },
    });
    assert.ok(deniedCall && 'result' in deniedCall);
    assert.equal((deniedCall.result as { isError?: boolean }).isError, true);

    // upsert_document creates nested folders & document on first call
    const upsert1 = await env.mcp.handleJsonRpcMessage(fullActor, origin, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'upsert_document',
        arguments: {
          title: 'Architecture RFC',
          folderPath: 'Engineering/Specs',
          rawContent: '---\ntags: [mcp, architecture]\n---\n# Initial RFC',
        },
      },
    });
    assert.ok(upsert1 && 'result' in upsert1);
    const createdPayload = JSON.parse(
      (upsert1.result as { content: Array<{ text: string }> }).content[0]!.text,
    );
    assert.equal(createdPayload.action, 'created');
    assert.equal(createdPayload.folderPath, 'Engineering/Specs');
    assert.equal(
      createdPayload.editorUrl,
      `${origin}/editor/${createdPayload.id}`,
    );

    // Second upsert with same folderPath + title updates instead of duplicating
    const upsert2 = await env.mcp.handleJsonRpcMessage(fullActor, origin, {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'upsert_document',
        arguments: {
          title: 'Architecture RFC',
          folderPath: 'Engineering/Specs',
          rawContent: '---\ntags: [mcp, architecture]\n---\n# Updated RFC',
        },
      },
    });
    assert.ok(upsert2 && 'result' in upsert2);
    const updatedPayload = JSON.parse(
      (upsert2.result as { content: Array<{ text: string }> }).content[0]!.text,
    );
    assert.equal(updatedPayload.action, 'updated');
    assert.equal(updatedPayload.id, createdPayload.id);

    // update_document with appendContent
    await env.mcp.handleJsonRpcMessage(fullActor, origin, {
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: {
        name: 'update_document',
        arguments: {
          id: createdPayload.id,
          appendContent: '## Appendix\nAdded by agent.',
        },
      },
    });

    // search_documents finds appended text
    const searchRes = await env.mcp.handleJsonRpcMessage(fullActor, origin, {
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: {
        name: 'search_documents',
        arguments: { query: 'Appendix', folderPath: 'Engineering' },
      },
    });
    assert.ok(searchRes && 'result' in searchRes);
    const searchPayload = JSON.parse(
      (searchRes.result as { content: Array<{ text: string }> }).content[0]!.text,
    );
    assert.equal(searchPayload.count, 1);
    assert.equal(searchPayload.results[0].id, createdPayload.id);

    // create_share_link returns public share URL
    const shareRes = await env.mcp.handleJsonRpcMessage(fullActor, origin, {
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: {
        name: 'create_share_link',
        arguments: {
          documentId: createdPayload.id,
          expiry: '7d',
          allowDownload: true,
        },
      },
    });
    assert.ok(shareRes && 'result' in shareRes);
    const sharePayload = JSON.parse(
      (shareRes.result as { content: Array<{ text: string }> }).content[0]!.text,
    );
    assert.ok(sharePayload.shareUrl.startsWith(`${origin}/s/`));
  });
});
