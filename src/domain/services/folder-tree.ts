import type { MarkdownDocument } from '../entities/document';
import type { FlattenedFolderOption, Folder, FolderTreeNode } from '../entities/folder';

/**
 * Checks whether moving `folderId` under `targetParentId` would create a cycle
 * (including moving a folder into itself or into any of its descendants).
 */
export function wouldCreateFolderCycle(
  folderId: string,
  targetParentId: string | null,
  folders: readonly Pick<Folder, 'id' | 'parentId'>[],
): boolean {
  if (targetParentId === null) return false;
  if (targetParentId === folderId) return true;

  const parentById = new Map(folders.map((f) => [f.id, f.parentId]));
  let cursor: string | null | undefined = targetParentId;
  const visited = new Set<string>();

  while (cursor) {
    if (cursor === folderId) {
      return true;
    }
    if (visited.has(cursor)) {
      break;
    }
    visited.add(cursor);
    cursor = parentById.get(cursor) ?? null;
  }

  return false;
}

/**
 * Returns the ancestor folders from root-most to the given folderId (inclusive).
 */
export function getFolderPath(
  folderId: string | null,
  folders: readonly Folder[],
): Folder[] {
  if (!folderId) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const chain: Folder[] = [];
  const visited = new Set<string>();
  let cursor: string | null = folderId;

  while (cursor) {
    if (visited.has(cursor)) break;
    visited.add(cursor);
    const folder = byId.get(cursor);
    if (!folder) break;
    chain.unshift(folder);
    cursor = folder.parentId ?? null;
  }

  return chain;
}

/**
 * Returns a set of all descendant folder IDs for a given folderId (excluding itself).
 */
export function getDescendantFolderIds(
  folderId: string,
  folders: readonly Pick<Folder, 'id' | 'parentId'>[],
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (folder.parentId) {
      const list = childrenByParent.get(folder.parentId) ?? [];
      list.push(folder.id);
      childrenByParent.set(folder.parentId, list);
    }
  }

  const descendants = new Set<string>();
  const stack = [...(childrenByParent.get(folderId) ?? [])];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || descendants.has(current)) continue;
    descendants.add(current);
    const next = childrenByParent.get(current);
    if (next) {
      stack.push(...next);
    }
  }
  return descendants;
}

/**
 * Builds a recursive folder tree plus root-level documents.
 * If searchQuery is provided, filters to matching folders/documents and preserves ancestor folders.
 */
export function buildFolderTree(
  folders: readonly Folder[],
  documents: readonly MarkdownDocument[],
  searchQuery = '',
): {
  readonly rootFolders: readonly FolderTreeNode[];
  readonly rootDocuments: readonly MarkdownDocument[];
  readonly matchingFolderIds: Set<string>;
} {
  const q = searchQuery.trim().toLowerCase();
  const folderById = new Map(folders.map((f) => [f.id, f]));

  const childFoldersMap = new Map<string | null, Folder[]>();
  for (const folder of folders) {
    const validParentId =
      folder.parentId && folderById.has(folder.parentId)
        ? folder.parentId
        : null;
    const list = childFoldersMap.get(validParentId) ?? [];
    list.push(folder);
    childFoldersMap.set(validParentId, list);
  }

  for (const list of childFoldersMap.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }

  const docsByFolderMap = new Map<string | null, MarkdownDocument[]>();
  for (const doc of documents) {
    const validFolderId =
      doc.folderId && folderById.has(doc.folderId) ? doc.folderId : null;
    const list = docsByFolderMap.get(validFolderId) ?? [];
    list.push(doc);
    docsByFolderMap.set(validFolderId, list);
  }

  const matchingFolderIds = new Set<string>();

  const buildNode = (
    folder: Folder,
    visited: Set<string>,
  ): FolderTreeNode | null => {
    if (visited.has(folder.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(folder.id);

    const directChildren = childFoldersMap.get(folder.id) ?? [];
    const directDocs = docsByFolderMap.get(folder.id) ?? [];

    const folderMatches = q ? folder.name.toLowerCase().includes(q) : true;

    const filteredDocs = q
      ? folderMatches
        ? directDocs
        : directDocs.filter(
            (doc) =>
              doc.title.toLowerCase().includes(q) ||
              doc.rawContent.toLowerCase().includes(q),
          )
      : directDocs;

    const builtChildren: FolderTreeNode[] = [];
    for (const child of directChildren) {
      const node = buildNode(child, nextVisited);
      if (node) {
        builtChildren.push(node);
      }
    }

    if (q && !folderMatches && filteredDocs.length === 0 && builtChildren.length === 0) {
      return null;
    }

    if (q && (filteredDocs.length > 0 || builtChildren.length > 0)) {
      matchingFolderIds.add(folder.id);
    }

    const totalDocCount =
      filteredDocs.length +
      builtChildren.reduce((sum, child) => sum + child.totalDocCount, 0);

    return {
      folder,
      children: builtChildren,
      documents: filteredDocs,
      totalDocCount,
    };
  };

  const topFolders = childFoldersMap.get(null) ?? [];
  const rootFolders: FolderTreeNode[] = [];
  for (const folder of topFolders) {
    const node = buildNode(folder, new Set());
    if (node) {
      rootFolders.push(node);
    }
  }

  const rawRootDocs = docsByFolderMap.get(null) ?? [];
  const rootDocuments = q
    ? rawRootDocs.filter(
        (doc) =>
          doc.title.toLowerCase().includes(q) ||
          doc.rawContent.toLowerCase().includes(q),
      )
    : rawRootDocs;

  return { rootFolders, rootDocuments, matchingFolderIds };
}

/**
 * Flattens folders into an indented list for "Move to folder" menus.
 */
export function flattenFoldersForSelect(
  folders: readonly Folder[],
  excludeIds?: ReadonlySet<string>,
): FlattenedFolderOption[] {
  const { rootFolders } = buildFolderTree(folders, []);
  const options: FlattenedFolderOption[] = [];

  const walk = (nodes: readonly FolderTreeNode[], depth: number, prefix: string) => {
    for (const node of nodes) {
      if (excludeIds?.has(node.folder.id)) continue;
      const path = prefix ? `${prefix} / ${node.folder.name}` : node.folder.name;
      options.push({
        id: node.folder.id,
        name: node.folder.name,
        path,
        depth,
      });
      walk(node.children, depth + 1, path);
    }
  };

  walk(rootFolders, 0, '');
  return options;
}
