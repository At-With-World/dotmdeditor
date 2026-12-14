import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  FilePlus,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Globe,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { FolderEntity, MarkdownDocumentEntity } from '../shared/db/schema';
import {
  buildFolderTree,
  flattenFoldersForSelect,
  getDescendantFolderIds,
  getFolderPath,
  type FolderTreeNode,
} from '../lib/folder-tree';

interface DocSidebarProps {
  readonly isOpen: boolean;
  readonly folders: readonly FolderEntity[];
  readonly documents: readonly MarkdownDocumentEntity[];
  readonly sharedDocIds?: ReadonlySet<string>;
  readonly activeDocId: string | null;
  readonly dirtyDocId: string | null;
  readonly userEmail: string;
  readonly isCreating: boolean;
  readonly onCloseMobile: () => void;
  readonly onSelectDocument: (docId: string) => void;
  readonly onCreateDocument: (folderId?: string | null) => void;
  readonly onRenameDocument: (docId: string, newTitle: string) => Promise<void>;
  readonly onDeleteDocument: (docId: string) => Promise<void>;
  readonly onMoveDocument: (docId: string, folderId: string | null) => Promise<void>;
  readonly onCreateFolder: (
    name: string,
    parentId?: string | null,
  ) => Promise<FolderEntity | null>;
  readonly onRenameFolder: (folderId: string, newName: string) => Promise<void>;
  readonly onDeleteFolder: (folderId: string) => Promise<void>;
  readonly onMoveFolder: (folderId: string, parentId: string | null) => Promise<void>;
}

type DragItem =
  | { readonly type: 'doc'; readonly id: string; readonly currentFolderId: string | null }
  | { readonly type: 'folder'; readonly id: string; readonly currentParentId: string | null };

type MoveTargetModal =
  | {
      readonly type: 'doc';
      readonly id: string;
      readonly label: string;
      readonly currentFolderId: string | null;
    }
  | {
      readonly type: 'folder';
      readonly id: string;
      readonly label: string;
      readonly currentParentId: string | null;
    };

const EXPANDED_STORAGE_KEY = 'dotmdeditor_expanded_folders';

function loadExpandedFolders(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(EXPANDED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
    return new Set();
  } catch {
    return new Set();
  }
}

export const DocSidebar: React.FC<DocSidebarProps> = ({
  isOpen,
  folders,
  documents,
  sharedDocIds,
  activeDocId,
  dirtyDocId,
  userEmail,
  isCreating,
  onCloseMobile,
  onSelectDocument,
  onCreateDocument,
  onRenameDocument,
  onDeleteDocument,
  onMoveDocument,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveFolder,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editingDocTitle, setEditingDocTitle] = useState('');
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const [creatingFolderParentId, setCreatingFolderParentId] = useState<
    string | null | undefined
  >(undefined);
  const [newFolderName, setNewFolderName] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() =>
    loadExpandedFolders(),
  );
  const [dragItem, setDragItem] = useState<DragItem | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | 'root' | null>(null);
  const [moveModal, setMoveModal] = useState<MoveTargetModal | null>(null);
  const [width, setWidth] = useState(272);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        EXPANDED_STORAGE_KEY,
        JSON.stringify(Array.from(expandedIds)),
      );
    } catch {
      // Ignore storage errors
    }
  }, [expandedIds]);

  useEffect(() => {
    if (!activeDocId) return;
    const activeDoc = documents.find((d) => d.id === activeDocId);
    if (!activeDoc?.folderId) return;
    const ancestors = getFolderPath(activeDoc.folderId, folders);
    if (ancestors.length === 0) return;
    setExpandedIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const ancestor of ancestors) {
        if (!next.has(ancestor.id)) {
          next.add(ancestor.id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeDocId, documents, folders]);

  const { rootFolders, rootDocuments, matchingFolderIds } = useMemo(
    () => buildFolderTree(folders, documents, searchQuery),
    [folders, documents, searchQuery],
  );

  const isSearching = searchQuery.trim().length > 0;

  const moveOptions = useMemo(() => {
    if (!moveModal) return [];
    if (moveModal.type === 'folder') {
      const excluded = getDescendantFolderIds(moveModal.id, folders);
      excluded.add(moveModal.id);
      return flattenFoldersForSelect(folders, excluded);
    }
    return flattenFoldersForSelect(folders);
  }, [folders, moveModal]);

  if (!isOpen) {
    return null;
  }

  const toggleExpand = (folderId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const ensureExpanded = (folderId: string) => {
    setExpandedIds((prev) => {
      if (prev.has(folderId)) return prev;
      const next = new Set(prev);
      next.add(folderId);
      return next;
    });
  };

  const startResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const next = Math.min(380, Math.max(220, startWidth + (moveEvent.clientX - startX)));
      setWidth(next);
    };

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const commitDocRename = async (docId: string) => {
    const trimmed = editingDocTitle.trim();
    if (trimmed) {
      await onRenameDocument(docId, trimmed);
    }
    setEditingDocId(null);
  };

  const commitFolderRename = async (folderId: string) => {
    const trimmed = editingFolderName.trim();
    if (trimmed) {
      await onRenameFolder(folderId, trimmed);
    }
    setEditingFolderId(null);
  };

  const startCreateFolder = (parentId: string | null) => {
    if (parentId) {
      ensureExpanded(parentId);
    }
    setCreatingFolderParentId(parentId);
    setNewFolderName('');
  };

  const commitCreateFolder = async () => {
    const trimmed = newFolderName.trim();
    const targetParent = creatingFolderParentId ?? null;
    setCreatingFolderParentId(undefined);
    setNewFolderName('');
    if (!trimmed) return;
    const created = await onCreateFolder(trimmed, targetParent);
    if (created) {
      ensureExpanded(created.id);
    }
  };

  const handleSelect = (docId: string) => {
    onSelectDocument(docId);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      onCloseMobile();
    }
  };

  const canDropOnFolder = (targetFolderId: string): boolean => {
    if (!dragItem) return false;
    if (dragItem.type === 'doc') {
      return dragItem.currentFolderId !== targetFolderId;
    }
    if (dragItem.id === targetFolderId) return false;
    if (dragItem.currentParentId === targetFolderId) return false;
    const descendants = getDescendantFolderIds(dragItem.id, folders);
    return !descendants.has(targetFolderId);
  };

  const canDropOnRoot = (): boolean => {
    if (!dragItem) return false;
    if (dragItem.type === 'doc') {
      return dragItem.currentFolderId !== null;
    }
    return dragItem.currentParentId !== null;
  };

  const handleDropOnFolder = async (e: React.DragEvent, targetFolderId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const item = dragItem;
    setDragItem(null);
    setDragOverTarget(null);
    if (!item || !canDropOnFolder(targetFolderId)) return;

    ensureExpanded(targetFolderId);
    if (item.type === 'doc') {
      await onMoveDocument(item.id, targetFolderId);
    } else {
      await onMoveFolder(item.id, targetFolderId);
    }
  };

  const handleDropOnRoot = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const item = dragItem;
    setDragItem(null);
    setDragOverTarget(null);
    if (!item || !canDropOnRoot()) return;

    if (item.type === 'doc') {
      await onMoveDocument(item.id, null);
    } else {
      await onMoveFolder(item.id, null);
    }
  };

  const renderCreateFolderInput = (depth: number) => (
    <div
      style={{ paddingLeft: `${depth * 14 + 8}px` }}
      className="h-9 flex items-center gap-1.5 pr-2 rounded-lg bg-surface-muted-light/70 dark:bg-surface-muted-dark/70 border border-brand-500/50"
    >
      <Folder className="w-4 h-4 shrink-0 text-brand-500 dark:text-accent-soft" strokeWidth={1.5} />
      <input
        type="text"
        value={newFolderName}
        onChange={(e) => setNewFolderName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            void commitCreateFolder();
          } else if (e.key === 'Escape') {
            setCreatingFolderParentId(undefined);
            setNewFolderName('');
          }
        }}
        placeholder="Folder name..."
        autoFocus
        className="flex-1 min-w-0 h-7 px-2 text-xs rounded-md bg-canvas-light dark:bg-canvas-dark border border-brand-500 text-text-primary-light dark:text-text-primary-dark focus:outline-none"
      />
      <button
        type="button"
        onClick={() => void commitCreateFolder()}
        className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-success cursor-pointer"
        aria-label="Create folder"
      >
        <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={() => {
          setCreatingFolderParentId(undefined);
          setNewFolderName('');
        }}
        className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark cursor-pointer"
        aria-label="Cancel folder creation"
      >
        <X className="w-3.5 h-3.5" strokeWidth={1.5} />
      </button>
    </div>
  );

  const renderDocumentRow = (doc: MarkdownDocumentEntity, depth: number) => {
    const isActive = doc.id === activeDocId;
    const isDirty = doc.id === dirtyDocId;
    const isEditing = editingDocId === doc.id;
    const isConfirmingDelete = confirmDeleteDocId === doc.id;

    return (
      <div
        key={doc.id}
        draggable={!isEditing && !isConfirmingDelete}
        onDragStart={(e) => {
          e.stopPropagation();
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', doc.id);
          setDragItem({
            type: 'doc',
            id: doc.id,
            currentFolderId: doc.folderId ?? null,
          });
        }}
        onDragEnd={() => {
          setDragItem(null);
          setDragOverTarget(null);
        }}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
        className={`group h-9 flex items-center justify-between gap-1.5 pr-2 rounded-lg text-sm transition-colors duration-150 ${
          isActive
            ? 'bg-surface-muted-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark font-medium'
            : 'text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light/60 dark:hover:bg-surface-muted-dark/60 hover:text-text-primary-light dark:hover:text-text-primary-dark'
        } ${dragItem?.type === 'doc' && dragItem.id === doc.id ? 'opacity-50' : ''}`}
      >
        {isEditing ? (
          <div className="flex items-center gap-1 flex-1 min-w-0">
            <input
              type="text"
              value={editingDocTitle}
              onChange={(e) => setEditingDocTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  void commitDocRename(doc.id);
                } else if (e.key === 'Escape') {
                  setEditingDocId(null);
                }
              }}
              autoFocus
              className="flex-1 min-w-0 h-7 px-2 text-xs rounded-md bg-canvas-light dark:bg-canvas-dark border border-brand-500 text-text-primary-light dark:text-text-primary-dark focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void commitDocRename(doc.id)}
              className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-success cursor-pointer"
              aria-label="Save name"
            >
              <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => setEditingDocId(null)}
              className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark cursor-pointer"
              aria-label="Cancel rename"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        ) : isConfirmingDelete ? (
          <div className="flex items-center justify-between gap-2 flex-1 min-w-0 text-xs">
            <span className="text-error font-medium truncate">Delete note?</span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteDocId(null);
                  void onDeleteDocument(doc.id);
                }}
                className="px-2 py-0.5 rounded bg-error text-white font-medium hover:opacity-90 cursor-pointer"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteDocId(null)}
                className="px-1.5 py-0.5 rounded text-text-secondary-light dark:text-text-secondary-dark hover:bg-canvas-light dark:hover:bg-canvas-dark cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => handleSelect(doc.id)}
              className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
            >
              <FileText
                className={`w-4 h-4 shrink-0 ${
                  isActive
                    ? 'text-brand-500 dark:text-accent-soft'
                    : 'text-text-muted-light dark:text-text-muted-dark'
                }`}
                strokeWidth={1.5}
              />
              <span className="truncate">{doc.title}</span>
              {sharedDocIds?.has(doc.id) && (
                <Globe
                  className="w-3.5 h-3.5 text-success shrink-0"
                  aria-label="Publicly shared"
                />
              )}
              {isDirty && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-brand-500 dark:bg-accent-soft shrink-0"
                  title="Unsaved changes"
                />
              )}
            </button>

            <div className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setMoveModal({
                    type: 'doc',
                    id: doc.id,
                    label: doc.title,
                    currentFolderId: doc.folderId ?? null,
                  })
                }
                className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                title="Move to folder"
                aria-label={`Move ${doc.title} to folder`}
              >
                <FolderInput className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteDocId(null);
                  setEditingDocId(doc.id);
                  setEditingDocTitle(doc.title);
                }}
                className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                title="Rename"
                aria-label={`Rename ${doc.title}`}
              >
                <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingDocId(null);
                  setConfirmDeleteDocId(doc.id);
                }}
                className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-text-muted-light dark:text-text-muted-dark hover:text-error cursor-pointer"
                title="Delete"
                aria-label={`Delete ${doc.title}`}
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  const renderFolderNode = (node: FolderTreeNode, depth: number): React.ReactNode => {
    const { folder, children, documents: folderDocs, totalDocCount } = node;
    const isExpanded =
      expandedIds.has(folder.id) ||
      (isSearching && matchingFolderIds.has(folder.id)) ||
      creatingFolderParentId === folder.id;
    const isEditing = editingFolderId === folder.id;
    const isConfirmingDelete = confirmDeleteFolderId === folder.id;
    const isDropTarget = dragOverTarget === folder.id && canDropOnFolder(folder.id);

    return (
      <div key={folder.id} className="space-y-0.5">
        <div
          draggable={!isEditing && !isConfirmingDelete}
          onDragStart={(e) => {
            e.stopPropagation();
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', folder.id);
            setDragItem({
              type: 'folder',
              id: folder.id,
              currentParentId: folder.parentId ?? null,
            });
          }}
          onDragEnd={() => {
            setDragItem(null);
            setDragOverTarget(null);
          }}
          onDragOver={(e) => {
            if (!canDropOnFolder(folder.id)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'move';
            if (dragOverTarget !== folder.id) {
              setDragOverTarget(folder.id);
            }
          }}
          onDragLeave={(e) => {
            e.stopPropagation();
            if (dragOverTarget === folder.id) {
              setDragOverTarget(null);
            }
          }}
          onDrop={(e) => void handleDropOnFolder(e, folder.id)}
          style={{ paddingLeft: `${depth * 14 + 6}px` }}
          className={`group h-9 flex items-center justify-between gap-1 pr-1.5 rounded-lg text-sm transition-colors duration-150 ${
            isDropTarget
              ? 'bg-brand-500/15 ring-1 ring-brand-500 text-text-primary-light dark:text-text-primary-dark'
              : 'text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light/60 dark:hover:bg-surface-muted-dark/60 hover:text-text-primary-light dark:hover:text-text-primary-dark'
          } ${dragItem?.type === 'folder' && dragItem.id === folder.id ? 'opacity-50' : ''}`}
        >
          {isEditing ? (
            <div className="flex items-center gap-1 flex-1 min-w-0">
              <input
                type="text"
                value={editingFolderName}
                onChange={(e) => setEditingFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    void commitFolderRename(folder.id);
                  } else if (e.key === 'Escape') {
                    setEditingFolderId(null);
                  }
                }}
                autoFocus
                className="flex-1 min-w-0 h-7 px-2 text-xs rounded-md bg-canvas-light dark:bg-canvas-dark border border-brand-500 text-text-primary-light dark:text-text-primary-dark focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void commitFolderRename(folder.id)}
                className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-success cursor-pointer"
                aria-label="Save folder name"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => setEditingFolderId(null)}
                className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark cursor-pointer"
                aria-label="Cancel folder rename"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>
          ) : isConfirmingDelete ? (
            <div className="flex items-center justify-between gap-1.5 flex-1 min-w-0 text-xs">
              <span className="text-error font-medium truncate">Delete folder?</span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteFolderId(null);
                    void onDeleteFolder(folder.id);
                  }}
                  className="px-2 py-0.5 rounded bg-error text-white font-medium hover:opacity-90 cursor-pointer"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteFolderId(null)}
                  className="px-1.5 py-0.5 rounded text-text-secondary-light dark:text-text-secondary-dark hover:bg-canvas-light dark:hover:bg-canvas-dark cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => toggleExpand(folder.id)}
                className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
              >
                {isExpanded ? (
                  <ChevronDown
                    className="w-3.5 h-3.5 shrink-0 text-text-muted-light dark:text-text-muted-dark"
                    strokeWidth={1.5}
                  />
                ) : (
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0 text-text-muted-light dark:text-text-muted-dark"
                    strokeWidth={1.5}
                  />
                )}
                {isExpanded ? (
                  <FolderOpen
                    className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400"
                    strokeWidth={1.5}
                  />
                ) : (
                  <Folder
                    className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400"
                    strokeWidth={1.5}
                  />
                )}
                <span className="truncate font-medium text-text-primary-light dark:text-text-primary-dark">
                  {folder.name}
                </span>
                {totalDocCount > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-text-muted-light dark:text-text-muted-dark shrink-0 group-hover:hidden">
                    {totalDocCount}
                  </span>
                )}
              </button>

              <div className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    ensureExpanded(folder.id);
                    onCreateDocument(folder.id);
                  }}
                  disabled={isCreating}
                  className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer disabled:opacity-50"
                  title="New note in folder"
                  aria-label={`New note in ${folder.name}`}
                >
                  <FilePlus className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startCreateFolder(folder.id);
                  }}
                  className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                  title="New subfolder"
                  aria-label={`New subfolder in ${folder.name}`}
                >
                  <FolderPlus className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMoveModal({
                      type: 'folder',
                      id: folder.id,
                      label: folder.name,
                      currentParentId: folder.parentId ?? null,
                    });
                  }}
                  className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                  title="Move folder"
                  aria-label={`Move ${folder.name}`}
                >
                  <FolderInput className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmDeleteFolderId(null);
                    setEditingFolderId(folder.id);
                    setEditingFolderName(folder.name);
                  }}
                  className="p-1 rounded hover:bg-canvas-light dark:hover:bg-canvas-dark text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                  title="Rename folder"
                  aria-label={`Rename ${folder.name}`}
                >
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingFolderId(null);
                    setConfirmDeleteFolderId(folder.id);
                  }}
                  className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-text-muted-light dark:text-text-muted-dark hover:text-error cursor-pointer"
                  title="Delete folder"
                  aria-label={`Delete ${folder.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </>
          )}
        </div>

        {isExpanded && (
          <div className="space-y-0.5">
            {creatingFolderParentId === folder.id && renderCreateFolderInput(depth + 1)}
            {children.map((child) => renderFolderNode(child, depth + 1))}
            {folderDocs.map((doc) => renderDocumentRow(doc, depth + 1))}
            {children.length === 0 &&
              folderDocs.length === 0 &&
              creatingFolderParentId !== folder.id && (
                <div
                  style={{ paddingLeft: `${(depth + 1) * 14 + 14}px` }}
                  className="py-1.5 text-xs italic text-text-muted-light dark:text-text-muted-dark"
                >
                  Empty folder
                </div>
              )}
          </div>
        )}
      </div>
    );
  };

  const isRootDropTarget = dragOverTarget === 'root' && canDropOnRoot();

  return (
    <>
      {/* Mobile backdrop */}
      <div
        onClick={onCloseMobile}
        aria-hidden="true"
        className="md:hidden fixed inset-0 top-14 bg-black/30 z-20"
      />

      <aside
        style={{ width }}
        className="fixed md:relative top-14 md:top-0 bottom-0 left-0 z-20 shrink-0 h-[calc(100vh-3.5rem)] md:h-full border-r border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark flex flex-col select-none"
      >
        <div className="p-4 space-y-3 border-b border-border-light dark:border-border-dark">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onCreateDocument(null)}
              disabled={isCreating}
              className="flex-1 h-9 flex items-center justify-center gap-2 px-3 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] duration-150 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>{isCreating ? 'Creating' : 'New note'}</span>
            </button>

            <button
              type="button"
              onClick={() => startCreateFolder(null)}
              className="h-9 w-9 shrink-0 flex items-center justify-center rounded-lg border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark transition-colors duration-150 cursor-pointer"
              title="New folder"
              aria-label="New folder"
            >
              <FolderPlus className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-text-muted-light dark:text-text-muted-dark absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search folders & notes"
              aria-label="Search folders and notes"
              className="w-full h-9 pl-8 pr-8 rounded-lg text-sm bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark placeholder:text-text-muted-light dark:placeholder:text-text-muted-dark focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 transition-colors duration-150"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        <div
          onDragOver={(e) => {
            if (!canDropOnRoot()) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (dragOverTarget !== 'root') {
              setDragOverTarget('root');
            }
          }}
          onDragLeave={() => {
            if (dragOverTarget === 'root') {
              setDragOverTarget(null);
            }
          }}
          onDrop={(e) => void handleDropOnRoot(e)}
          className={`flex-1 overflow-y-auto px-3 py-4 transition-colors ${
            isRootDropTarget ? 'bg-brand-500/8 ring-1 ring-inset ring-brand-500/40' : ''
          }`}
        >
          <div className="flex items-center justify-between px-2 mb-2 text-xs text-text-muted-light dark:text-text-muted-dark">
            <span className="font-medium">Documents</span>
            {dragItem && canDropOnRoot() ? (
              <span className="text-[11px] font-medium text-brand-500 dark:text-accent-soft">
                Drop for root
              </span>
            ) : (
              <span className="font-mono tabular-nums">{documents.length}</span>
            )}
          </div>

          <div className="space-y-0.5">
            {creatingFolderParentId === null && renderCreateFolderInput(0)}

            {rootFolders.length === 0 &&
            rootDocuments.length === 0 &&
            creatingFolderParentId === undefined ? (
              <div className="px-2 py-8 text-center text-xs text-text-muted-light dark:text-text-muted-dark">
                {documents.length === 0 && folders.length === 0
                  ? 'No notes or folders yet'
                  : 'No matching items'}
              </div>
            ) : (
              <>
                {rootFolders.map((node) => renderFolderNode(node, 0))}
                {rootDocuments.map((doc) => renderDocumentRow(doc, 0))}
              </>
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-border-light dark:border-border-dark text-xs text-text-muted-light dark:text-text-muted-dark truncate">
          {userEmail}
        </div>

        {/* Resizable handle */}
        <div
          onMouseDown={startResize}
          className="hidden md:block absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-brand-500/40 transition-colors duration-150"
          title="Drag to resize"
        />
      </aside>

      {/* Move to folder modal */}
      {moveModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setMoveModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-border-light dark:border-border-dark">
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-text-primary-light dark:text-text-primary-dark">
                  Move {moveModal.type === 'doc' ? 'note' : 'folder'}
                </h3>
                <p className="text-xs text-text-muted-light dark:text-text-muted-dark truncate">
                  {moveModal.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoveModal(null)}
                className="p-1 rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-muted-light dark:text-text-muted-dark cursor-pointer"
                aria-label="Close move dialog"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto p-2 space-y-0.5">
              <button
                type="button"
                onClick={async () => {
                  const target = moveModal;
                  setMoveModal(null);
                  if (target.type === 'doc') {
                    await onMoveDocument(target.id, null);
                  } else {
                    await onMoveFolder(target.id, null);
                  }
                }}
                disabled={
                  moveModal.type === 'doc'
                    ? moveModal.currentFolderId === null
                    : moveModal.currentParentId === null
                }
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark disabled:opacity-40 disabled:cursor-default cursor-pointer"
              >
                <Folder
                  className="w-4 h-4 text-text-muted-light dark:text-text-muted-dark shrink-0"
                  strokeWidth={1.5}
                />
                <span className="font-medium">Root (No folder)</span>
              </button>

              {moveOptions.map((opt) => {
                const isCurrent =
                  moveModal.type === 'doc'
                    ? moveModal.currentFolderId === opt.id
                    : moveModal.currentParentId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isCurrent}
                    onClick={async () => {
                      const target = moveModal;
                      setMoveModal(null);
                      ensureExpanded(opt.id);
                      if (target.type === 'doc') {
                        await onMoveDocument(target.id, opt.id);
                      } else {
                        await onMoveFolder(target.id, opt.id);
                      }
                    }}
                    style={{ paddingLeft: `${opt.depth * 14 + 12}px` }}
                    className="w-full flex items-center gap-2 pr-3 py-2 rounded-lg text-sm text-left hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark disabled:opacity-40 disabled:cursor-default cursor-pointer"
                  >
                    <Folder
                      className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0"
                      strokeWidth={1.5}
                    />
                    <span className="truncate">{opt.name}</span>
                  </button>
                );
              })}

              {moveOptions.length === 0 && (
                <div className="px-3 py-4 text-center text-xs text-text-muted-light dark:text-text-muted-dark">
                  No other folders available.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
