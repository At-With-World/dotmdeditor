import {
  normalizeDocumentTitle,
  type MarkdownDocument,
} from '../../domain/entities/document.ts';
import { normalizeFolderName, type Folder } from '../../domain/entities/folder.ts';
import type { DocumentRepository } from '../../domain/repositories/document-repository';
import type { FolderRepository } from '../../domain/repositories/folder-repository';
import type { Clock, IdGenerator } from '../../domain/repositories/ports';
import {
  isIgnoredArchivePath,
  MAX_IMPORT_DOCUMENTS,
  MAX_IMPORT_FOLDER_DEPTH,
  MAX_IMPORT_FOLDERS,
  MAX_SINGLE_FILE_BYTES,
  MAX_TOTAL_UNCOMPRESSED_BYTES,
  normalizeArchivePath,
} from '../../domain/services/import-parser.ts';
import { parseFrontmatter } from '../../domain/services/markdown.ts';

export interface ImportUseCaseDeps {
  readonly documentRepo: DocumentRepository;
  readonly folderRepo: FolderRepository;
  readonly idGenerator: IdGenerator;
  readonly clock: Clock;
}

export interface ImportDocumentInput {
  readonly folderPath: string | null;
  readonly title: string;
  readonly rawContent: string;
}

export interface ImportWorkspaceInput {
  readonly targetFolderId?: string | null;
  readonly folders: readonly string[];
  readonly documents: readonly ImportDocumentInput[];
}

export interface ImportWorkspaceResult {
  readonly createdFolders: readonly Folder[];
  readonly createdDocuments: readonly MarkdownDocument[];
  readonly reusedFolderCount: number;
  readonly skippedDuplicateDocumentCount: number;
}

function makeFolderKey(parentId: string | null, name: string): string {
  return `${parentId ?? '__root__'}::${name.toLowerCase()}`;
}

function makeDocumentFingerprint(
  folderId: string | null,
  title: string,
  rawContent: string,
): string {
  return `${folderId ?? '__root__'}::${title.toLowerCase()}::${rawContent}`;
}

export function createImportUseCases(deps: ImportUseCaseDeps) {
  const { documentRepo, folderRepo, idGenerator, clock } = deps;

  return {
    async importWorkspace(
      userId: string,
      input: ImportWorkspaceInput,
    ): Promise<ImportWorkspaceResult> {
      const targetFolderId = input.targetFolderId ?? null;
      if (targetFolderId) {
        const exists = await folderRepo.existsForUser(targetFolderId, userId);
        if (!exists) {
          throw new Error('Target folder not found.');
        }
      }

      if (input.folders.length > MAX_IMPORT_FOLDERS) {
        throw new Error(`Cannot import more than ${MAX_IMPORT_FOLDERS} folders at once.`);
      }
      if (input.documents.length > MAX_IMPORT_DOCUMENTS) {
        throw new Error(
          `Cannot import more than ${MAX_IMPORT_DOCUMENTS} documents at once.`,
        );
      }

      if (input.folders.length === 0 && input.documents.length === 0) {
        throw new Error('Nothing to import.');
      }

      let totalContentBytes = 0;
      for (const docInput of input.documents) {
        if (docInput.rawContent.length > MAX_SINGLE_FILE_BYTES) {
          throw new Error('A document exceeds the maximum allowed size.');
        }
        totalContentBytes += docInput.rawContent.length;
        if (totalContentBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
          throw new Error('Total import content exceeds the maximum allowed size.');
        }
      }

      const existingFolders = await folderRepo.listByUser(userId);
      const folderByKey = new Map<string, Folder>();
      for (const folder of existingFolders) {
        folderByKey.set(makeFolderKey(folder.parentId ?? null, folder.name), folder);
      }

      const pathToFolderId = new Map<string, string>();
      const createdFolders: Folder[] = [];
      let reusedFolderCount = 0;

      const ensureFolderPath = async (rawPath: string): Promise<string | null> => {
        const normalized = normalizeArchivePath(rawPath);
        if (!normalized || isIgnoredArchivePath(normalized)) return targetFolderId;

        const cached = pathToFolderId.get(normalized);
        if (cached) return cached;

        const segments = normalized.split('/').filter(Boolean);
        if (segments.length > MAX_IMPORT_FOLDER_DEPTH) {
          throw new Error(
            `Folder nesting depth exceeds the maximum of ${MAX_IMPORT_FOLDER_DEPTH} levels.`,
          );
        }

        let currentParentId: string | null = targetFolderId;
        let accumulatedPath = '';

        for (const segment of segments) {
          const cleanName = normalizeFolderName(segment.slice(0, 120));
          accumulatedPath = accumulatedPath
            ? `${accumulatedPath}/${cleanName}`
            : cleanName;

          const existingPathId = pathToFolderId.get(accumulatedPath);
          if (existingPathId) {
            currentParentId = existingPathId;
            continue;
          }

          const key = makeFolderKey(currentParentId, cleanName);
          const existingFolder = folderByKey.get(key);
          if (existingFolder) {
            pathToFolderId.set(accumulatedPath, existingFolder.id);
            currentParentId = existingFolder.id;
            reusedFolderCount += 1;
            continue;
          }

          if (createdFolders.length >= MAX_IMPORT_FOLDERS) {
            throw new Error(
              `Cannot import more than ${MAX_IMPORT_FOLDERS} folders at once.`,
            );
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
          pathToFolderId.set(accumulatedPath, newFolder.id);
          createdFolders.push(newFolder);
          currentParentId = newFolder.id;
        }

        if (currentParentId) {
          pathToFolderId.set(normalized, currentParentId);
        }
        return currentParentId;
      };

      // Create all explicit folders first (sorted shallowest-first)
      const sortedFolders = [...input.folders].sort((a, b) => {
        const depthA = normalizeArchivePath(a).split('/').length;
        const depthB = normalizeArchivePath(b).split('/').length;
        return depthA - depthB;
      });

      for (const folderPath of sortedFolders) {
        await ensureFolderPath(folderPath);
      }

      // Load existing documents for idempotent deduplication on retries
      const existingDocs = await documentRepo.listByUser(userId);
      const existingDocFingerprints = new Set<string>();
      for (const doc of existingDocs) {
        existingDocFingerprints.add(
          makeDocumentFingerprint(doc.folderId ?? null, doc.title, doc.rawContent),
        );
      }

      // Create all documents inside their resolved folders (skipping exact duplicates)
      const createdDocuments: MarkdownDocument[] = [];
      let skippedDuplicateDocumentCount = 0;
      for (const docInput of input.documents) {
        const resolvedFolderId = docInput.folderPath
          ? await ensureFolderPath(docInput.folderPath)
          : targetFolderId;

        const normalizedTitle = normalizeDocumentTitle(docInput.title.slice(0, 200));
        const fingerprint = makeDocumentFingerprint(
          resolvedFolderId,
          normalizedTitle,
          docInput.rawContent,
        );
        if (existingDocFingerprints.has(fingerprint)) {
          skippedDuplicateDocumentCount += 1;
          continue;
        }

        const now = clock.nowIso();
        const parsed = parseFrontmatter(docInput.rawContent);
        const newDoc: MarkdownDocument = {
          id: idGenerator.nextId(),
          userId,
          folderId: resolvedFolderId,
          title: normalizedTitle,
          frontmatter: parsed.frontmatter,
          rawContent: docInput.rawContent,
          bodyContent: parsed.bodyContent,
          createdAt: now,
          updatedAt: now,
        };

        await documentRepo.create(newDoc);
        existingDocFingerprints.add(fingerprint);
        createdDocuments.push(newDoc);
      }

      return {
        createdFolders,
        createdDocuments,
        reusedFolderCount,
        skippedDuplicateDocumentCount,
      };
    },
  };
}

export type ImportUseCases = ReturnType<typeof createImportUseCases>;
