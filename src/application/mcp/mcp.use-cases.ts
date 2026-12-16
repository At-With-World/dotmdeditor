import {
  hasApiTokenScope,
  type ApiTokenScope,
  type AuthenticatedApiActor,
} from '../../domain/entities/api-token.ts';
import {
  normalizeDocumentTitle,
  type MarkdownDocument,
} from '../../domain/entities/document.ts';
import { normalizeFolderName, type Folder } from '../../domain/entities/folder.ts';
import {
  computeShareExpiresAt,
  isShareExpired,
  type ShareExpiryOption,
} from '../../domain/entities/share.ts';
import type { DocumentRepository } from '../../domain/repositories/document-repository';
import type { FolderRepository } from '../../domain/repositories/folder-repository';
import type {
  Clock,
  IdGenerator,
  TokenGenerator,
} from '../../domain/repositories/ports';
import type { ShareRepository } from '../../domain/repositories/share-repository';
import {
  MAX_IMPORT_FOLDER_DEPTH,
  normalizeArchivePath,
} from '../../domain/services/import-parser.ts';
import { parseFrontmatter } from '../../domain/services/markdown.ts';

export const MCP_SERVER_NAME = 'dotmdeditor-mcp';
export const MCP_SERVER_VERSION = '1.0.0';
export const MCP_SUPPORTED_PROTOCOL_VERSIONS = [
  '2025-03-26',
  '2024-11-05',
] as const;
export const MAX_MCP_DOCUMENT_BYTES = 512 * 1024; // 512 KB

export interface McpUseCaseDeps {
  readonly documentRepo: DocumentRepository;
  readonly folderRepo: FolderRepository;
  readonly shareRepo: ShareRepository;
  readonly tokenGenerator: TokenGenerator;
  readonly idGenerator: IdGenerator;
  readonly clock: Clock;
}

export interface JsonRpcRequest {
  readonly jsonrpc?: unknown;
  readonly id?: string | number | null;
  readonly method?: unknown;
  readonly params?: unknown;
}

export interface JsonRpcSuccessResponse {
  readonly jsonrpc: '2.0';
  readonly id: string | number | null;
  readonly result: unknown;
}

export interface JsonRpcErrorResponse {
  readonly jsonrpc: '2.0';
  readonly id: string | number | null;
  readonly error: {
    readonly code: number;
    readonly message: string;
    readonly data?: unknown;
  };
}

export type JsonRpcResponse = JsonRpcSuccessResponse | JsonRpcErrorResponse;

export interface McpToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly requiredScope: ApiTokenScope;
  readonly inputSchema: Record<string, unknown>;
}

const MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'list_folders',
    description:
      'List all folders in the user workspace with their IDs, parent IDs, and full slash-separated paths (e.g., "Engineering/Specs").',
    requiredScope: 'docs:read',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'create_folder',
    description:
      'Create a folder (or nested folder hierarchy) by slash-separated folderPath (e.g., "Engineering/Architecture/RFCs"). Reuses existing folders idempotently.',
    requiredScope: 'docs:write',
    inputSchema: {
      type: 'object',
      properties: {
        folderPath: {
          type: 'string',
          description:
            'Slash-separated folder path to ensure exists, e.g. "Engineering/RFCs".',
        },
        parentId: {
          type: 'string',
          description: 'Optional parent folder ID to nest under.',
        },
      },
      required: ['folderPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_documents',
    description:
      'List markdown documents in the user workspace. Optionally filter by folderId or folderPath.',
    requiredScope: 'docs:read',
    inputSchema: {
      type: 'object',
      properties: {
        folderId: {
          type: 'string',
          description: 'Filter to documents directly inside this folder ID.',
        },
        folderPath: {
          type: 'string',
          description:
            'Filter to documents directly inside this slash-separated folder path.',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of documents to return (default 50, max 200).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_document',
    description:
      'Read a full markdown document by its ID, including rawContent (with YAML frontmatter), parsed frontmatter, title, folder path, and editor URL.',
    requiredScope: 'docs:read',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'The document ID.',
        },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'search_documents',
    description:
      'Search markdown documents across title, frontmatter tags, and body content (case-insensitive substring match).',
    requiredScope: 'docs:read',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query text.',
        },
        folderPath: {
          type: 'string',
          description: 'Optional folder path to restrict search.',
        },
        limit: {
          type: 'number',
          description: 'Maximum results to return (default 20, max 50).',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_document',
    description:
      'Create a new markdown document in dotmdeditor. Supports optional YAML frontmatter inside rawContent, Mermaid diagrams, and KaTeX math. Automatically creates nested folders when folderPath is provided.',
    requiredScope: 'docs:write',
    inputSchema: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Document title (max 200 chars).',
        },
        rawContent: {
          type: 'string',
          description:
            'Full Markdown content, optionally starting with YAML frontmatter (--- ... ---).',
        },
        folderId: {
          type: 'string',
          description: 'Optional existing folder ID.',
        },
        folderPath: {
          type: 'string',
          description:
            'Optional slash-separated folder path (e.g., "Docs/API"). Missing folders are created automatically.',
        },
      },
      required: ['title', 'rawContent'],
      additionalProperties: false,
    },
  },
  {
    name: 'upsert_document',
    description:
      'Idempotently create or update a markdown document. If id is given, updates that document; otherwise matches an existing document with the same title in the target folder (by folderId or folderPath) and updates it, or creates a new one if none exists.',
    requiredScope: 'docs:write',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Optional existing document ID to update.',
        },
        title: {
          type: 'string',
          description: 'Document title (max 200 chars).',
        },
        rawContent: {
          type: 'string',
          description:
            'Full Markdown content, optionally starting with YAML frontmatter (--- ... ---).',
        },
        folderId: {
          type: 'string',
          description: 'Optional existing folder ID.',
        },
        folderPath: {
          type: 'string',
          description:
            'Optional slash-separated folder path (e.g., "Docs/API"). Missing folders are created automatically.',
        },
      },
      required: ['title', 'rawContent'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_document',
    description:
      'Update an existing markdown document by ID. Provide rawContent to replace the full content, or appendContent to append to the end of the document. Title is optional and preserves the existing title if omitted.',
    requiredScope: 'docs:write',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'The document ID to update.',
        },
        title: {
          type: 'string',
          description: 'Optional new title.',
        },
        rawContent: {
          type: 'string',
          description: 'Replacement full Markdown content.',
        },
        appendContent: {
          type: 'string',
          description:
            'Markdown snippet to append to the end of the existing document (ignored if rawContent is also provided).',
        },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_share_link',
    description:
      'Enable (or retrieve existing) public read-only share link for a document.',
    requiredScope: 'shares:write',
    inputSchema: {
      type: 'object',
      properties: {
        documentId: {
          type: 'string',
          description: 'The document ID to share.',
        },
        expiry: {
          type: 'string',
          enum: ['never', '24h', '7d', '30d'],
          description: 'Optional expiration window (default "never").',
        },
        allowDownload: {
          type: 'boolean',
          description: 'Allow visitors to download raw Markdown (default false).',
        },
        allowDownloadPdf: {
          type: 'boolean',
          description: 'Allow visitors to export PDF (default false).',
        },
      },
      required: ['documentId'],
      additionalProperties: false,
    },
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asOptionalString(
  obj: Record<string, unknown>,
  key: string,
): string | undefined {
  const val = obj[key];
  if (val === undefined || val === null) return undefined;
  if (typeof val !== 'string') {
    throw new Error(`Parameter "${key}" must be a string.`);
  }
  return val;
}

function asRequiredString(obj: Record<string, unknown>, key: string): string {
  const val = asOptionalString(obj, key);
  if (val === undefined || val.length === 0) {
    throw new Error(`Parameter "${key}" is required and must be a non-empty string.`);
  }
  return val;
}

function asOptionalBoolean(
  obj: Record<string, unknown>,
  key: string,
  defaultValue: boolean,
): boolean {
  const val = obj[key];
  if (val === undefined || val === null) return defaultValue;
  if (typeof val !== 'boolean') {
    throw new Error(`Parameter "${key}" must be a boolean.`);
  }
  return val;
}

function asOptionalNumber(
  obj: Record<string, unknown>,
  key: string,
  defaultValue: number,
  min: number,
  max: number,
): number {
  const val = obj[key];
  if (val === undefined || val === null) return defaultValue;
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new Error(`Parameter "${key}" must be a number.`);
  }
  return Math.max(min, Math.min(max, Math.floor(val)));
}

function makeFolderKey(parentId: string | null, name: string): string {
  return `${parentId ?? '__root__'}::${name.toLowerCase()}`;
}

function buildFolderPathMap(folders: readonly Folder[]): Map<string, string> {
  const byId = new Map<string, Folder>();
  for (const folder of folders) {
    byId.set(folder.id, folder);
  }

  const cache = new Map<string, string>();
  const resolvePath = (folderId: string, visited = new Set<string>()): string => {
    const cached = cache.get(folderId);
    if (cached !== undefined) return cached;
    const folder = byId.get(folderId);
    if (!folder) return '';
    if (visited.has(folderId)) return folder.name;
    visited.add(folderId);
    const parentPath = folder.parentId ? resolvePath(folder.parentId, visited) : '';
    const fullPath = parentPath ? `${parentPath}/${folder.name}` : folder.name;
    cache.set(folderId, fullPath);
    return fullPath;
  };

  for (const folder of folders) {
    resolvePath(folder.id);
  }
  return cache;
}

function buildEditorUrl(baseOrigin: string, docId: string): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/g, '');
  return `${cleanOrigin}/editor/${docId}`;
}

function buildShareUrl(baseOrigin: string, shareToken: string): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/g, '');
  return `${cleanOrigin}/s/${shareToken}`;
}

function createSearchSnippet(body: string, queryLower: string): string {
  const lower = body.toLowerCase();
  const idx = lower.indexOf(queryLower);
  if (idx === -1) {
    return body.slice(0, 160).trim();
  }
  const start = Math.max(0, idx - 60);
  const end = Math.min(body.length, idx + queryLower.length + 100);
  const prefix = start > 0 ? '...' : '';
  const suffix = end < body.length ? '...' : '';
  return `${prefix}${body.slice(start, end).trim()}${suffix}`;
}

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcErrorResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: data !== undefined ? { code, message, data } : { code, message },
  };
}

function toolResultText(payload: unknown, isError = false) {
  return {
    content: [
      {
        type: 'text',
        text:
          typeof payload === 'string'
            ? payload
            : JSON.stringify(payload, null, 2),
      },
    ],
    ...(isError ? { isError: true } : {}),
  };
}

export function createMcpUseCases(deps: McpUseCaseDeps) {
  const {
    documentRepo,
    folderRepo,
    shareRepo,
    tokenGenerator,
    idGenerator,
    clock,
  } = deps;

  async function ensureFolderPath(
    userId: string,
    rawPath: string,
    baseParentId: string | null = null,
  ): Promise<{
    readonly folderId: string | null;
    readonly folderPath: string | null;
    readonly createdFolders: readonly Folder[];
  }> {
    if (baseParentId) {
      const exists = await folderRepo.existsForUser(baseParentId, userId);
      if (!exists) {
        throw new Error('Parent folder not found.');
      }
    }

    const normalized = normalizeArchivePath(rawPath);
    if (!normalized) {
      return { folderId: baseParentId, folderPath: null, createdFolders: [] };
    }

    const segments = normalized.split('/').filter(Boolean);
    if (segments.length > MAX_IMPORT_FOLDER_DEPTH) {
      throw new Error(
        `Folder nesting depth exceeds the maximum of ${MAX_IMPORT_FOLDER_DEPTH} levels.`,
      );
    }

    const existingFolders = await folderRepo.listByUser(userId);
    const folderByKey = new Map<string, Folder>();
    for (const folder of existingFolders) {
      folderByKey.set(makeFolderKey(folder.parentId ?? null, folder.name), folder);
    }

    let currentParentId: string | null = baseParentId;
    const createdFolders: Folder[] = [];

    for (const segment of segments) {
      const cleanName = normalizeFolderName(segment.slice(0, 120));
      const key = makeFolderKey(currentParentId, cleanName);
      const existing = folderByKey.get(key);
      if (existing) {
        currentParentId = existing.id;
        continue;
      }

      const now = clock.nowIso();
      const newFolder: Folder = {
        id: idGenerator.nextId(),
        userId,
        name: cleanName,
        parentId: currentParentId,
        createdAt: now,
        updatedAt: now,
      };
      await folderRepo.create(newFolder);
      folderByKey.set(key, newFolder);
      createdFolders.push(newFolder);
      currentParentId = newFolder.id;
    }

    const allFolders = [...existingFolders, ...createdFolders];
    const pathMap = buildFolderPathMap(allFolders);
    const resolvedPath = currentParentId ? (pathMap.get(currentParentId) ?? null) : null;

    return {
      folderId: currentParentId,
      folderPath: resolvedPath,
      createdFolders,
    };
  }

  async function resolveTargetFolder(
    userId: string,
    folderId: string | undefined,
    folderPath: string | undefined,
  ): Promise<{
    readonly folderId: string | null;
    readonly folderPath: string | null;
  }> {
    if (folderPath && folderPath.trim().length > 0) {
      const ensured = await ensureFolderPath(userId, folderPath, folderId ?? null);
      return { folderId: ensured.folderId, folderPath: ensured.folderPath };
    }

    if (folderId) {
      const folder = await folderRepo.findByIdForUser(folderId, userId);
      if (!folder) {
        throw new Error('Target folder not found.');
      }
      const folders = await folderRepo.listByUser(userId);
      const pathMap = buildFolderPathMap(folders);
      return {
        folderId: folder.id,
        folderPath: pathMap.get(folder.id) ?? folder.name,
      };
    }

    return { folderId: null, folderPath: null };
  }

  async function executeTool(
    actor: AuthenticatedApiActor,
    baseOrigin: string,
    toolName: string,
    rawArgs: Record<string, unknown>,
  ): Promise<ReturnType<typeof toolResultText>> {
    const toolDef = MCP_TOOLS.find((t) => t.name === toolName);
    if (!toolDef) {
      return toolResultText(`Unknown tool "${toolName}".`, true);
    }

    if (!hasApiTokenScope(actor.scopes, toolDef.requiredScope)) {
      return toolResultText(
        `Insufficient scope: tool "${toolName}" requires "${toolDef.requiredScope}".`,
        true,
      );
    }

    try {
      switch (toolName) {
        case 'list_folders': {
          const folders = await folderRepo.listByUser(actor.userId);
          const pathMap = buildFolderPathMap(folders);
          const items = folders
            .map((f) => ({
              id: f.id,
              name: f.name,
              parentId: f.parentId,
              path: pathMap.get(f.id) ?? f.name,
              updatedAt: f.updatedAt,
            }))
            .sort((a, b) => a.path.localeCompare(b.path));
          return toolResultText({ count: items.length, folders: items });
        }

        case 'create_folder': {
          const folderPath = asRequiredString(rawArgs, 'folderPath');
          const parentId = asOptionalString(rawArgs, 'parentId') ?? null;
          const result = await ensureFolderPath(actor.userId, folderPath, parentId);
          return toolResultText({
            folderId: result.folderId,
            folderPath: result.folderPath,
            createdCount: result.createdFolders.length,
          });
        }

        case 'list_documents': {
          const folderIdFilter = asOptionalString(rawArgs, 'folderId');
          const folderPathFilter = asOptionalString(rawArgs, 'folderPath');
          const limit = asOptionalNumber(rawArgs, 'limit', 50, 1, 200);

          const [docs, folders] = await Promise.all([
            documentRepo.listByUser(actor.userId),
            folderRepo.listByUser(actor.userId),
          ]);
          const pathMap = buildFolderPathMap(folders);

          let targetFolderId: string | null | undefined = folderIdFilter;
          if (folderPathFilter !== undefined) {
            const normalizedFilter = normalizeArchivePath(folderPathFilter).toLowerCase();
            const matchedEntry = Array.from(pathMap.entries()).find(
              ([, path]) => path.toLowerCase() === normalizedFilter,
            );
            if (!matchedEntry) {
              return toolResultText({
                count: 0,
                documents: [],
                note: `Folder path "${folderPathFilter}" does not exist.`,
              });
            }
            targetFolderId = matchedEntry[0];
          }

          const filtered = docs
            .filter((d) =>
              targetFolderId !== undefined ? d.folderId === targetFolderId : true,
            )
            .slice(0, limit)
            .map((d) => ({
              id: d.id,
              title: d.title,
              folderId: d.folderId,
              folderPath: d.folderId ? (pathMap.get(d.folderId) ?? null) : null,
              frontmatter: d.frontmatter,
              updatedAt: d.updatedAt,
              editorUrl: buildEditorUrl(baseOrigin, d.id),
            }));

          return toolResultText({ count: filtered.length, documents: filtered });
        }

        case 'get_document': {
          const id = asRequiredString(rawArgs, 'id');
          const doc = await documentRepo.findByIdForUser(id, actor.userId);
          if (!doc) {
            return toolResultText(`Document "${id}" not found.`, true);
          }
          const folders = await folderRepo.listByUser(actor.userId);
          const pathMap = buildFolderPathMap(folders);

          return toolResultText({
            id: doc.id,
            title: doc.title,
            folderId: doc.folderId,
            folderPath: doc.folderId ? (pathMap.get(doc.folderId) ?? null) : null,
            frontmatter: doc.frontmatter,
            rawContent: doc.rawContent,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
            editorUrl: buildEditorUrl(baseOrigin, doc.id),
          });
        }

        case 'search_documents': {
          const query = asRequiredString(rawArgs, 'query').trim();
          const folderPathFilter = asOptionalString(rawArgs, 'folderPath');
          const limit = asOptionalNumber(rawArgs, 'limit', 20, 1, 50);

          const [docs, folders] = await Promise.all([
            documentRepo.listByUser(actor.userId),
            folderRepo.listByUser(actor.userId),
          ]);
          const pathMap = buildFolderPathMap(folders);
          const queryLower = query.toLowerCase();
          const normalizedFolderPrefix = folderPathFilter
            ? normalizeArchivePath(folderPathFilter).toLowerCase()
            : null;

          const matches = docs
            .filter((doc) => {
              if (normalizedFolderPrefix) {
                const docPath = doc.folderId
                  ? (pathMap.get(doc.folderId) ?? '').toLowerCase()
                  : '';
                if (
                  docPath !== normalizedFolderPrefix &&
                  !docPath.startsWith(`${normalizedFolderPrefix}/`)
                ) {
                  return false;
                }
              }
              const inTitle = doc.title.toLowerCase().includes(queryLower);
              const inBody = doc.bodyContent.toLowerCase().includes(queryLower);
              const inFrontmatter = JSON.stringify(doc.frontmatter)
                .toLowerCase()
                .includes(queryLower);
              return inTitle || inBody || inFrontmatter;
            })
            .slice(0, limit)
            .map((doc) => ({
              id: doc.id,
              title: doc.title,
              folderId: doc.folderId,
              folderPath: doc.folderId ? (pathMap.get(doc.folderId) ?? null) : null,
              snippet: createSearchSnippet(doc.bodyContent, queryLower),
              updatedAt: doc.updatedAt,
              editorUrl: buildEditorUrl(baseOrigin, doc.id),
            }));

          return toolResultText({
            query,
            count: matches.length,
            results: matches,
          });
        }

        case 'create_document': {
          const title = normalizeDocumentTitle(
            asRequiredString(rawArgs, 'title').slice(0, 200),
          );
          const rawContent = asOptionalString(rawArgs, 'rawContent') ?? '';
          if (rawContent.length > MAX_MCP_DOCUMENT_BYTES) {
            return toolResultText(
              `Document exceeds maximum allowed size (${MAX_MCP_DOCUMENT_BYTES} bytes).`,
              true,
            );
          }

          const target = await resolveTargetFolder(
            actor.userId,
            asOptionalString(rawArgs, 'folderId'),
            asOptionalString(rawArgs, 'folderPath'),
          );

          const now = clock.nowIso();
          const parsed = parseFrontmatter(rawContent);
          const newDoc: MarkdownDocument = {
            id: idGenerator.nextId(),
            userId: actor.userId,
            folderId: target.folderId,
            title,
            frontmatter: parsed.frontmatter,
            rawContent,
            bodyContent: parsed.bodyContent,
            createdAt: now,
            updatedAt: now,
          };

          await documentRepo.create(newDoc);

          return toolResultText({
            action: 'created',
            id: newDoc.id,
            title: newDoc.title,
            folderId: newDoc.folderId,
            folderPath: target.folderPath,
            updatedAt: newDoc.updatedAt,
            editorUrl: buildEditorUrl(baseOrigin, newDoc.id),
          });
        }

        case 'upsert_document': {
          const id = asOptionalString(rawArgs, 'id');
          const title = normalizeDocumentTitle(
            asRequiredString(rawArgs, 'title').slice(0, 200),
          );
          const rawContent = asOptionalString(rawArgs, 'rawContent') ?? '';
          if (rawContent.length > MAX_MCP_DOCUMENT_BYTES) {
            return toolResultText(
              `Document exceeds maximum allowed size (${MAX_MCP_DOCUMENT_BYTES} bytes).`,
              true,
            );
          }

          const folderIdInput = asOptionalString(rawArgs, 'folderId');
          const folderPathInput = asOptionalString(rawArgs, 'folderPath');
          const hasFolderTarget =
            folderIdInput !== undefined || folderPathInput !== undefined;

          let existingDoc: MarkdownDocument | null = null;
          let targetFolder: {
            readonly folderId: string | null;
            readonly folderPath: string | null;
          } = { folderId: null, folderPath: null };

          if (id) {
            existingDoc = await documentRepo.findByIdForUser(id, actor.userId);
            if (!existingDoc) {
              return toolResultText(`Document "${id}" not found.`, true);
            }
            if (hasFolderTarget) {
              targetFolder = await resolveTargetFolder(
                actor.userId,
                folderIdInput,
                folderPathInput,
              );
            } else {
              const folders = await folderRepo.listByUser(actor.userId);
              const pathMap = buildFolderPathMap(folders);
              targetFolder = {
                folderId: existingDoc.folderId,
                folderPath: existingDoc.folderId
                  ? (pathMap.get(existingDoc.folderId) ?? null)
                  : null,
              };
            }
          } else {
            targetFolder = await resolveTargetFolder(
              actor.userId,
              folderIdInput,
              folderPathInput,
            );
            const docs = await documentRepo.listByUser(actor.userId);
            existingDoc =
              docs.find(
                (d) =>
                  d.folderId === targetFolder.folderId &&
                  d.title.toLowerCase() === title.toLowerCase(),
              ) ?? null;
          }

          const now = clock.nowIso();
          const parsed = parseFrontmatter(rawContent);

          if (existingDoc) {
            await documentRepo.updateContent({
              id: existingDoc.id,
              userId: actor.userId,
              title,
              frontmatter: parsed.frontmatter,
              rawContent,
              bodyContent: parsed.bodyContent,
              updatedAt: now,
            });
            if (existingDoc.folderId !== targetFolder.folderId) {
              await documentRepo.updateFolder({
                id: existingDoc.id,
                userId: actor.userId,
                folderId: targetFolder.folderId,
                updatedAt: now,
              });
            }

            return toolResultText({
              action: 'updated',
              id: existingDoc.id,
              title,
              folderId: targetFolder.folderId,
              folderPath: targetFolder.folderPath,
              updatedAt: now,
              editorUrl: buildEditorUrl(baseOrigin, existingDoc.id),
            });
          }

          const newDoc: MarkdownDocument = {
            id: idGenerator.nextId(),
            userId: actor.userId,
            folderId: targetFolder.folderId,
            title,
            frontmatter: parsed.frontmatter,
            rawContent,
            bodyContent: parsed.bodyContent,
            createdAt: now,
            updatedAt: now,
          };

          await documentRepo.create(newDoc);

          return toolResultText({
            action: 'created',
            id: newDoc.id,
            title: newDoc.title,
            folderId: newDoc.folderId,
            folderPath: targetFolder.folderPath,
            updatedAt: newDoc.updatedAt,
            editorUrl: buildEditorUrl(baseOrigin, newDoc.id),
          });
        }

        case 'update_document': {
          const id = asRequiredString(rawArgs, 'id');
          const existing = await documentRepo.findByIdForUser(id, actor.userId);
          if (!existing) {
            return toolResultText(`Document "${id}" not found.`, true);
          }

          const titleInput = asOptionalString(rawArgs, 'title');
          const rawContentInput = asOptionalString(rawArgs, 'rawContent');
          const appendContentInput = asOptionalString(rawArgs, 'appendContent');

          if (
            titleInput === undefined &&
            rawContentInput === undefined &&
            appendContentInput === undefined
          ) {
            return toolResultText(
              'Provide at least one of "title", "rawContent", or "appendContent".',
              true,
            );
          }

          const nextTitle =
            titleInput !== undefined
              ? normalizeDocumentTitle(titleInput.slice(0, 200))
              : existing.title;

          let nextRawContent = existing.rawContent;
          if (rawContentInput !== undefined) {
            nextRawContent = rawContentInput;
          } else if (appendContentInput !== undefined) {
            const separator =
              existing.rawContent.length > 0 && !existing.rawContent.endsWith('\n')
                ? '\n\n'
                : existing.rawContent.length > 0
                  ? '\n'
                  : '';
            nextRawContent = `${existing.rawContent}${separator}${appendContentInput}`;
          }

          if (nextRawContent.length > MAX_MCP_DOCUMENT_BYTES) {
            return toolResultText(
              `Document exceeds maximum allowed size (${MAX_MCP_DOCUMENT_BYTES} bytes).`,
              true,
            );
          }

          const now = clock.nowIso();
          const parsed = parseFrontmatter(nextRawContent);

          await documentRepo.updateContent({
            id: existing.id,
            userId: actor.userId,
            title: nextTitle,
            frontmatter: parsed.frontmatter,
            rawContent: nextRawContent,
            bodyContent: parsed.bodyContent,
            updatedAt: now,
          });

          return toolResultText({
            action: 'updated',
            id: existing.id,
            title: nextTitle,
            folderId: existing.folderId,
            updatedAt: now,
            editorUrl: buildEditorUrl(baseOrigin, existing.id),
          });
        }

        case 'create_share_link': {
          const documentId = asRequiredString(rawArgs, 'documentId');
          const expiryRaw = asOptionalString(rawArgs, 'expiry') ?? 'never';
          if (
            expiryRaw !== 'never' &&
            expiryRaw !== '24h' &&
            expiryRaw !== '7d' &&
            expiryRaw !== '30d'
          ) {
            return toolResultText(
              'Parameter "expiry" must be one of: "never", "24h", "7d", "30d".',
              true,
            );
          }
          const expiry: ShareExpiryOption = expiryRaw;
          const allowDownload = asOptionalBoolean(rawArgs, 'allowDownload', false);
          const allowDownloadPdf = asOptionalBoolean(
            rawArgs,
            'allowDownloadPdf',
            false,
          );

          const docExists = await documentRepo.existsForUser(
            documentId,
            actor.userId,
          );
          if (!docExists) {
            return toolResultText(`Document "${documentId}" not found.`, true);
          }

          const nowIso = clock.nowIso();
          const expiresAt = computeShareExpiresAt(expiry, clock.nowMs());
          const existing = await shareRepo.findByDocumentForUser(
            documentId,
            actor.userId,
          );

          let shareToken: string;
          if (existing && existing.isActive && !isShareExpired(existing.expiresAt, nowIso)) {
            shareToken = existing.shareToken;
            await shareRepo.updateExpiry({
              id: existing.id,
              userId: actor.userId,
              expiresAt,
              updatedAt: nowIso,
            });
            if (allowDownload !== existing.allowDownload) {
              await shareRepo.updateAllowDownload({
                id: existing.id,
                userId: actor.userId,
                allowDownload,
                updatedAt: nowIso,
              });
            }
            if (allowDownloadPdf !== existing.allowDownloadPdf) {
              await shareRepo.updateAllowDownloadPdf({
                id: existing.id,
                userId: actor.userId,
                allowDownloadPdf,
                updatedAt: nowIso,
              });
            }
          } else {
            if (existing) {
              await shareRepo.deleteByIdForUser(existing.id, actor.userId);
            }
            shareToken = tokenGenerator.generateShareToken();
            await shareRepo.create({
              id: idGenerator.nextId(),
              documentId,
              userId: actor.userId,
              shareToken,
              isActive: true,
              allowDownload,
              allowDownloadPdf,
              expiresAt,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
          }

          return toolResultText({
            documentId,
            shareUrl: buildShareUrl(baseOrigin, shareToken),
            expiresAt,
            allowDownload,
            allowDownloadPdf,
          });
        }

        default:
          return toolResultText(`Unknown tool "${toolName}".`, true);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unexpected tool execution error.';
      return toolResultText(message, true);
    }
  }

  return {
    listToolDefinitions(): readonly McpToolDefinition[] {
      return MCP_TOOLS;
    },

    /**
     * Handles a single JSON-RPC 2.0 MCP message.
     * Returns null for JSON-RPC notifications (no response expected).
     */
    async handleJsonRpcMessage(
      actor: AuthenticatedApiActor,
      baseOrigin: string,
      payload: unknown,
    ): Promise<JsonRpcResponse | null> {
      if (!isRecord(payload)) {
        return jsonRpcError(null, -32600, 'Invalid Request: expected JSON object.');
      }

      const req = payload as JsonRpcRequest;
      const hasId = 'id' in payload && req.id !== undefined;
      const id: string | number | null =
        typeof req.id === 'string' || typeof req.id === 'number' ? req.id : null;

      if (req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
        return jsonRpcError(
          id,
          -32600,
          'Invalid Request: jsonrpc must be "2.0" and method must be a string.',
        );
      }

      // JSON-RPC Notifications (no id) do not receive a response body
      if (!hasId) {
        return null;
      }

      switch (req.method) {
        case 'initialize': {
          const params = isRecord(req.params) ? req.params : {};
          const requestedVersion =
            typeof params.protocolVersion === 'string'
              ? params.protocolVersion
              : MCP_SUPPORTED_PROTOCOL_VERSIONS[0];
          const negotiatedVersion = (
            MCP_SUPPORTED_PROTOCOL_VERSIONS as readonly string[]
          ).includes(requestedVersion)
            ? requestedVersion
            : MCP_SUPPORTED_PROTOCOL_VERSIONS[0];

          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: negotiatedVersion,
              capabilities: {
                tools: { listChanged: false },
              },
              serverInfo: {
                name: MCP_SERVER_NAME,
                version: MCP_SERVER_VERSION,
              },
              instructions:
                'Use dotmdeditor MCP tools to read, search, create, and update Markdown documentation. Prefer upsert_document with folderPath (e.g., "Engineering/Specs") so repeated runs update existing docs cleanly instead of creating duplicates.',
            },
          };
        }

        case 'ping':
          return { jsonrpc: '2.0', id, result: {} };

        case 'tools/list': {
          // Only expose tools permitted by this token's scopes
          const permittedTools = MCP_TOOLS.filter((t) =>
            hasApiTokenScope(actor.scopes, t.requiredScope),
          ).map(({ name, description, inputSchema }) => ({
            name,
            description,
            inputSchema,
          }));

          return {
            jsonrpc: '2.0',
            id,
            result: { tools: permittedTools },
          };
        }

        case 'tools/call': {
          if (!isRecord(req.params) || typeof req.params.name !== 'string') {
            return jsonRpcError(
              id,
              -32602,
              'Invalid params: "name" (string) is required for tools/call.',
            );
          }

          const rawArgs = isRecord(req.params.arguments)
            ? req.params.arguments
            : {};
          const result = await executeTool(
            actor,
            baseOrigin,
            req.params.name,
            rawArgs,
          );

          return { jsonrpc: '2.0', id, result };
        }

        default:
          return jsonRpcError(id, -32601, `Method not found: "${req.method}".`);
      }
    },
  };
}

export type McpUseCases = ReturnType<typeof createMcpUseCases>;
