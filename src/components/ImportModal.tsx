import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  FileArchive,
  FileText,
  Folder as FolderIcon,
  Image as ImageIcon,
  Info,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { ImportWorkspaceResult } from '../application/imports/import.use-cases';
import type { MarkdownDocument } from '../domain/entities/document';
import type { Folder } from '../domain/entities/folder';
import {
  formatBytes,
  rewriteMarkdownImageLinks,
} from '../domain/services/asset-utils';
import { flattenFoldersForSelect } from '../domain/services/folder-tree';
import {
  parseImportFiles,
  type ImportDocumentItem,
  type ImportPlan,
} from '../domain/services/import-parser';
import { uploadImageAsset } from '../infrastructure/browser/asset-upload';
import { importWorkspaceFn } from '../server/import.functions';

export interface ImportCompleteSummary extends ImportWorkspaceResult {
  readonly uploadedAssetCount: number;
}

interface ImportModalProps {
  readonly isOpen: boolean;
  readonly folders: readonly Folder[];
  readonly initialFolderId: string | null;
  readonly isOnline: boolean;
  readonly onClose: () => void;
  readonly onImportSuccess: (result: ImportCompleteSummary) => void;
}

interface PreviewTreeNode {
  readonly name: string;
  readonly path: string;
  readonly children: PreviewTreeNode[];
  readonly documents: ImportDocumentItem[];
}

function buildPreviewTree(plan: ImportPlan): {
  readonly rootFolders: PreviewTreeNode[];
  readonly rootDocuments: ImportDocumentItem[];
} {
  const nodeMap = new Map<string, PreviewTreeNode>();
  const rootFolders: PreviewTreeNode[] = [];

  for (const folderPath of plan.folders) {
    const segments = folderPath.split('/');
    const name = segments[segments.length - 1] ?? folderPath;
    const node: PreviewTreeNode = {
      name,
      path: folderPath,
      children: [],
      documents: [],
    };
    nodeMap.set(folderPath, node);

    if (segments.length === 1) {
      rootFolders.push(node);
    } else {
      const parentPath = segments.slice(0, -1).join('/');
      const parent = nodeMap.get(parentPath);
      if (parent) {
        parent.children.push(node);
      } else {
        rootFolders.push(node);
      }
    }
  }

  const rootDocuments: ImportDocumentItem[] = [];
  for (const doc of plan.documents) {
    if (doc.folderPath) {
      const folderNode = nodeMap.get(doc.folderPath);
      if (folderNode) {
        folderNode.documents.push(doc);
        continue;
      }
    }
    rootDocuments.push(doc);
  }

  return { rootFolders, rootDocuments };
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  folders,
  initialFolderId,
  isOnline,
  onClose,
  onImportSuccess,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [targetFolderId, setTargetFolderId] = useState<string | null>(initialFolderId);
  const [selectedFileNames, setSelectedFileNames] = useState<string[]>([]);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTargetFolderId(initialFolderId);
      setSelectedFileNames([]);
      setPlan(null);
      setError(null);
      setIsParsing(false);
      setIsImporting(false);
      setImportProgress(null);
      setIsDragging(false);
    }
  }, [isOpen, initialFolderId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isImporting, onClose]);

  const folderOptions = useMemo(() => flattenFoldersForSelect(folders), [folders]);

  const previewTree = useMemo(
    () => (plan ? buildPreviewTree(plan) : null),
    [plan],
  );

  if (!isOpen) {
    return null;
  }

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setError(null);
    setIsParsing(true);
    setSelectedFileNames(files.map((f) => f.name));

    try {
      const parsed = await parseImportFiles(files);
      if (parsed.documents.length === 0 && parsed.folders.length === 0) {
        setPlan(null);
        setError(
          parsed.skippedFiles.length > 0 || parsed.assets.length > 0
            ? 'No Markdown (.md) files or folders were found in the selected files.'
            : 'The selected file is empty.',
        );
      } else {
        setPlan(parsed);
      }
    } catch (err: unknown) {
      setPlan(null);
      setError(
        err instanceof Error ? err.message : 'Could not read the selected files.',
      );
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleClearSelection = () => {
    setPlan(null);
    setSelectedFileNames([]);
    setError(null);
    setImportProgress(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!plan || isImporting) return;
    if (!isOnline) {
      setError('You are offline. Reconnect to import notes.');
      return;
    }

    setIsImporting(true);
    setError(null);

    try {
      const assetUrlByPath = new Map<string, string>();
      const totalAssets = plan.assets.length;

      if (totalAssets > 0) {
        let uploaded = 0;
        const concurrency = 4;
        let nextIndex = 0;

        const uploadWorker = async () => {
          while (nextIndex < totalAssets) {
            const currentIndex = nextIndex++;
            const asset = plan.assets[currentIndex];
            if (!asset) continue;

            setImportProgress(`Uploading images (${uploaded + 1}/${totalAssets})...`);
            const rawBytes = await asset.readBytes();
            const bufferCopy = new Uint8Array(rawBytes.byteLength);
            bufferCopy.set(rawBytes);
            const blob = new Blob([bufferCopy], { type: asset.mimeType });
            const res = await uploadImageAsset(blob, asset.filename);
            assetUrlByPath.set(asset.sourcePath, res.url);
            uploaded += 1;
            setImportProgress(`Uploading images (${uploaded}/${totalAssets})...`);
          }
        };

        await Promise.all(
          Array.from({ length: Math.min(concurrency, totalAssets) }, () =>
            uploadWorker(),
          ),
        );
      }

      const rewrittenDocuments = plan.documents.map((doc) => ({
        folderPath: doc.folderPath,
        title: doc.title,
        rawContent: rewriteMarkdownImageLinks(
          doc.rawContent,
          doc.sourcePath,
          assetUrlByPath,
        ),
      }));

      const BATCH_SIZE = 40;
      const allCreatedFolders: Folder[] = [];
      const allCreatedDocuments: MarkdownDocument[] = [];
      let totalReusedFolders = 0;
      let totalSkippedDuplicates = 0;

      const runImportBatchWithRetry = async (payload: {
        targetFolderId: string | null;
        folders: string[];
        documents: Array<{
          folderPath: string | null;
          title: string;
          rawContent: string;
        }>;
      }) => {
        let lastErr: unknown;
        for (let attempt = 0; attempt <= 2; attempt++) {
          try {
            return await importWorkspaceFn({ data: payload });
          } catch (err: unknown) {
            lastErr = err;
            if (attempt < 2) {
              await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
            }
          }
        }
        throw lastErr;
      };

      if (rewrittenDocuments.length === 0) {
        setImportProgress('Creating folders...');
        const res = await runImportBatchWithRetry({
          targetFolderId,
          folders: [...plan.folders],
          documents: [],
        });
        allCreatedFolders.push(...res.createdFolders);
        totalReusedFolders += res.reusedFolderCount;
        totalSkippedDuplicates += res.skippedDuplicateDocumentCount;
      } else {
        for (let i = 0; i < rewrittenDocuments.length; i += BATCH_SIZE) {
          const batchDocs = rewrittenDocuments.slice(i, i + BATCH_SIZE);
          const isFirstBatch = i === 0;
          const processedCount = Math.min(i + batchDocs.length, rewrittenDocuments.length);
          setImportProgress(
            rewrittenDocuments.length > BATCH_SIZE
              ? `Importing notes (${processedCount}/${rewrittenDocuments.length})...`
              : 'Creating folders & notes...',
          );

          const res = await runImportBatchWithRetry({
            targetFolderId,
            folders: isFirstBatch ? [...plan.folders] : [],
            documents: batchDocs,
          });
          allCreatedFolders.push(...res.createdFolders);
          allCreatedDocuments.push(...res.createdDocuments);
          totalReusedFolders += res.reusedFolderCount;
          totalSkippedDuplicates += res.skippedDuplicateDocumentCount;
        }
      }

      onImportSuccess({
        createdFolders: allCreatedFolders,
        createdDocuments: allCreatedDocuments,
        reusedFolderCount: totalReusedFolders,
        skippedDuplicateDocumentCount: totalSkippedDuplicates,
        uploadedAssetCount: assetUrlByPath.size,
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to import notes. Please try again.',
      );
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  const renderPreviewFolder = (node: PreviewTreeNode, depth: number): React.ReactNode => (
    <div key={node.path} className="space-y-0.5">
      <div
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
        className="flex items-center gap-1.5 py-1 pr-2 text-xs text-text-primary-light dark:text-text-primary-dark"
      >
        <FolderIcon
          className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400"
          strokeWidth={1.5}
        />
        <span className="font-medium truncate">{node.name}</span>
      </div>
      {node.children.map((child) => renderPreviewFolder(child, depth + 1))}
      {node.documents.map((doc) => (
        <div
          key={doc.sourcePath}
          style={{ paddingLeft: `${(depth + 1) * 14 + 6}px` }}
          className="flex items-center gap-1.5 py-1 pr-2 text-xs text-text-secondary-light dark:text-text-secondary-dark"
        >
          <FileText
            className="w-3.5 h-3.5 shrink-0 text-text-muted-light dark:text-text-muted-dark"
            strokeWidth={1.5}
          />
          <span className="truncate">{doc.title}</span>
        </div>
      ))}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={() => {
        if (!isImporting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
        className="w-full max-w-lg rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark shadow-xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border-light dark:border-border-dark">
          <div className="min-w-0">
            <h2
              id="import-modal-title"
              className="text-base font-medium text-text-primary-light dark:text-text-primary-dark"
            >
              Import notes
            </h2>
            <p className="text-xs text-text-muted-light dark:text-text-muted-dark mt-0.5">
              Import <span className="font-mono">.md</span> files directly or a{' '}
              <span className="font-mono">.zip</span> archive (max 100 MB ZIP, 1 MB/image).
            </p>
          </div>
          <button
            type="button"
            disabled={isImporting}
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-muted-light dark:text-text-muted-dark cursor-pointer disabled:opacity-40"
            aria-label="Close import dialog"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Destination folder */}
          <div className="space-y-1.5">
            <label
              htmlFor="import-destination"
              className="block text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark"
            >
              Destination folder
            </label>
            <select
              id="import-destination"
              value={targetFolderId ?? ''}
              disabled={isImporting}
              onChange={(e) => setTargetFolderId(e.target.value || null)}
              className="w-full h-9 px-3 rounded-lg text-sm bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 disabled:opacity-50"
            >
              <option value="">Root (No folder)</option>
              {folderOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {'\u00A0'.repeat(opt.depth * 3)}
                  {opt.path}
                </option>
              ))}
            </select>
          </div>

          {/* Drop zone or preview */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.markdown,.zip"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                void handleFilesSelected(e.target.files);
              }
            }}
          />

          {!plan ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isImporting && !isParsing) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (!isImporting && !isParsing && e.dataTransfer.files.length > 0) {
                  void handleFilesSelected(e.dataTransfer.files);
                }
              }}
              onClick={() => {
                if (!isImporting && !isParsing) {
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
                isDragging
                  ? 'border-brand-500 bg-brand-500/5'
                  : 'border-border-light dark:border-border-dark hover:border-text-muted-light dark:hover:border-text-muted-dark bg-canvas-light/50 dark:bg-canvas-dark/50'
              }`}
            >
              {isParsing ? (
                <div className="flex flex-col items-center gap-2 text-text-secondary-light dark:text-text-secondary-dark">
                  <Loader2 className="w-6 h-6 animate-spin text-brand-500" strokeWidth={1.5} />
                  <p className="text-sm font-medium">Reading files...</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-surface-muted-light dark:bg-surface-muted-dark flex items-center justify-center text-text-secondary-light dark:text-text-secondary-dark">
                    <Upload className="w-5 h-5" strokeWidth={1.5} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-text-primary-light dark:text-text-primary-dark">
                      Drop <span className="font-mono">.md</span> or{' '}
                      <span className="font-mono">.zip</span> files here, or click to browse
                    </p>
                    <p className="text-xs text-text-muted-light dark:text-text-muted-dark">
                      Folders &amp; image assets inside a ZIP will be uploaded and linked automatically
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border-light dark:border-border-dark bg-surface-muted-light/50 dark:bg-surface-muted-dark/40">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  <FileArchive
                    className="w-4 h-4 shrink-0 text-brand-500 dark:text-accent-soft"
                    strokeWidth={1.5}
                  />
                  <span className="font-medium text-text-primary-light dark:text-text-primary-dark truncate">
                    {selectedFileNames.length === 1
                      ? selectedFileNames[0]
                      : `${selectedFileNames.length} files selected`}
                  </span>
                  <span className="text-text-muted-light dark:text-text-muted-dark shrink-0 tabular-nums">
                    ({plan.folders.length}{' '}
                    {plan.folders.length === 1 ? 'folder' : 'folders'},{' '}
                    {plan.documents.length}{' '}
                    {plan.documents.length === 1 ? 'note' : 'notes'}
                    {plan.assets.length > 0
                      ? `, ${plan.assets.length} ${plan.assets.length === 1 ? 'image' : 'images'}`
                      : ''}
                    )
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={handleClearSelection}
                  className="text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer disabled:opacity-40 shrink-0"
                >
                  Change
                </button>
              </div>

              <div className="max-h-56 overflow-y-auto p-2.5 space-y-0.5">
                {previewTree?.rootFolders.map((node) => renderPreviewFolder(node, 0))}
                {previewTree?.rootDocuments.map((doc) => (
                  <div
                    key={doc.sourcePath}
                    className="flex items-center gap-1.5 py-1 px-1.5 text-xs text-text-secondary-light dark:text-text-secondary-dark"
                  >
                    <FileText
                      className="w-3.5 h-3.5 shrink-0 text-text-muted-light dark:text-text-muted-dark"
                      strokeWidth={1.5}
                    />
                    <span className="truncate">{doc.title}</span>
                  </div>
                ))}
              </div>

              {plan.assets.length > 0 && (
                <div className="px-3.5 py-2 border-t border-border-light dark:border-border-dark bg-surface-muted-light/30 dark:bg-surface-muted-dark/30 flex items-center gap-2 text-xs text-text-secondary-light dark:text-text-secondary-dark">
                  <ImageIcon
                    className="w-3.5 h-3.5 shrink-0 text-brand-500 dark:text-accent-soft"
                    strokeWidth={1.5}
                  />
                  <span>
                    {plan.assets.length}{' '}
                    {plan.assets.length === 1 ? 'image asset' : 'image assets'} will be uploaded to cloud storage and linked in your notes.
                  </span>
                </div>
              )}

              {plan.oversizedAssets.length > 0 && (
                <div className="px-3.5 py-2 border-t border-border-light dark:border-border-dark bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.5} />
                  <span>
                    {plan.oversizedAssets.length}{' '}
                    {plan.oversizedAssets.length === 1 ? 'image exceeds' : 'images exceed'} the 1 MB limit and will be skipped:{' '}
                    {plan.oversizedAssets
                      .slice(0, 3)
                      .map((a) => `${a.sourcePath} (${formatBytes(a.size)})`)
                      .join(', ')}
                    {plan.oversizedAssets.length > 3
                      ? ` +${plan.oversizedAssets.length - 3} more`
                      : ''}
                    .
                  </span>
                </div>
              )}

              {plan.skippedFiles.length > 0 && (
                <div className="px-3.5 py-2 border-t border-border-light dark:border-border-dark bg-surface-muted-light/30 dark:bg-surface-muted-dark/30 flex items-center gap-2 text-xs text-text-muted-light dark:text-text-muted-dark">
                  <Info className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                  <span>
                    {plan.skippedFiles.length} unsupported{' '}
                    {plan.skippedFiles.length === 1 ? 'file' : 'files'} will be skipped.
                  </span>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-error/30 bg-red-50/70 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-error">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-border-light dark:border-border-dark bg-surface-muted-light/30 dark:bg-surface-muted-dark/20">
          <button
            type="button"
            disabled={isImporting}
            onClick={onClose}
            className="h-9 px-4 rounded-lg text-sm font-medium border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark transition-colors cursor-pointer disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!plan || isImporting || isParsing || !isOnline}
            onClick={() => void handleConfirmImport()}
            className="h-9 inline-flex items-center justify-center gap-2 px-4 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] duration-150 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
          >
            {isImporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                <span>{importProgress ?? 'Importing...'}</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" strokeWidth={1.5} />
                <span>
                  {plan
                    ? `Import ${plan.documents.length > 0 ? `${plan.documents.length} ${plan.documents.length === 1 ? 'note' : 'notes'}` : `${plan.folders.length} ${plan.folders.length === 1 ? 'folder' : 'folders'}`}`
                    : 'Import'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
