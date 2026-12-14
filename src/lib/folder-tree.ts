export {
  wouldCreateFolderCycle,
  getFolderPath,
  getDescendantFolderIds,
  buildFolderTree,
  flattenFoldersForSelect,
} from '../domain/services/folder-tree';

export type {
  FolderTreeNode,
  FlattenedFolderOption,
} from '../domain/entities/folder';
