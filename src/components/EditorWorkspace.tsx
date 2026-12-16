import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bold,
  BookOpen,
  ChevronDown,
  Code,
  Columns2,
  FileCode2,
  GitBranch,
  Heading,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Loader2,
  Minus,
  PenLine,
  Pilcrow,
  Quote,
  Strikethrough,
  Table2,
  Underline,
} from 'lucide-react';
import type { CursorPosition, ThemeMode, ViewMode } from '../domain/entities/ui';
import { extractAltTextFromFilename } from '../domain/services/asset-utils';
import type { BlockTextStyle } from '../domain/services/markdown';
import { uploadImageAsset } from '../infrastructure/browser/asset-upload';
import {
  CodeMirrorEditor,
  type CodeMirrorEditorHandle,
  type FormatAction,
} from './CodeMirrorEditor';
import { MarkdownPreview } from './MarkdownPreview';

interface EditorWorkspaceProps {
  readonly rawContent: string;
  readonly onContentChange: (content: string) => void;
  readonly onCursorChange: (pos: CursorPosition) => void;
  readonly viewMode: ViewMode;
  readonly onViewModeChange: (mode: ViewMode) => void;
  readonly theme: ThemeMode;
  readonly isOnline?: boolean;
  readonly onToast?: (type: 'success' | 'error', message: string) => void;
  readonly editorHandleRef?: React.RefObject<CodeMirrorEditorHandle | null>;
}

const BLOCK_STYLE_OPTIONS: ReadonlyArray<{
  readonly action: BlockTextStyle;
  readonly label: string;
  readonly syntax: string;
  readonly hierarchy?: string;
  readonly indentClass?: string;
  readonly previewClass: string;
  readonly icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    action: 'paragraph',
    label: 'Paragraph',
    syntax: 'Text',
    previewClass: 'text-xs font-normal',
    icon: Pilcrow,
  },
  {
    action: 'heading1',
    label: 'Heading 1',
    syntax: '#',
    hierarchy: 'A.',
    indentClass: 'pl-0',
    previewClass: 'font-serif text-base font-medium',
    icon: Heading1,
  },
  {
    action: 'heading2',
    label: 'Heading 2',
    syntax: '##',
    hierarchy: '1.',
    indentClass: 'pl-1.5',
    previewClass: 'font-serif text-sm font-medium',
    icon: Heading2,
  },
  {
    action: 'heading3',
    label: 'Heading 3',
    syntax: '###',
    hierarchy: 'a.',
    indentClass: 'pl-3',
    previewClass: 'font-serif text-[13px] font-medium',
    icon: Heading3,
  },
  {
    action: 'heading4',
    label: 'Heading 4',
    syntax: '####',
    hierarchy: '1)',
    indentClass: 'pl-4',
    previewClass: 'font-sans text-xs font-semibold',
    icon: Heading4,
  },
  {
    action: 'heading5',
    label: 'Heading 5',
    syntax: '#####',
    hierarchy: 'a)',
    indentClass: 'pl-5',
    previewClass: 'font-sans text-xs font-medium',
    icon: Heading5,
  },
  {
    action: 'heading6',
    label: 'Heading 6',
    syntax: '######',
    hierarchy: '(1)',
    indentClass: 'pl-6',
    previewClass: 'font-mono text-[11px] font-medium uppercase tracking-wide',
    icon: Heading6,
  },
];

const FORMAT_TOOLS: ReadonlyArray<{
  readonly action: FormatAction;
  readonly label: string;
  readonly icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { action: 'bold', label: 'Bold', icon: Bold },
  { action: 'italic', label: 'Italic', icon: Italic },
  { action: 'underline', label: 'Underline', icon: Underline },
  { action: 'strikethrough', label: 'Strikethrough', icon: Strikethrough },
  { action: 'list', label: 'Bullet list', icon: List },
  { action: 'orderedList', label: 'Ordered list', icon: ListOrdered },
  { action: 'checklist', label: 'Checklist', icon: ListChecks },
  { action: 'quote', label: 'Quote', icon: Quote },
  { action: 'inlineCode', label: 'Inline code', icon: Code },
  { action: 'codeBlock', label: 'Code block', icon: FileCode2 },
  { action: 'table', label: 'Insert table', icon: Table2 },
  { action: 'mermaid', label: 'Insert Mermaid diagram', icon: GitBranch },
  { action: 'hr', label: 'Horizontal rule', icon: Minus },
  { action: 'link', label: 'Link', icon: Link2 },
];

const VIEW_MODES: ReadonlyArray<{
  readonly mode: ViewMode;
  readonly label: string;
  readonly title: string;
  readonly desktopOnly?: boolean;
  readonly icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { mode: 'edit', label: 'Write', title: 'Write', icon: PenLine },
  {
    mode: 'split',
    label: 'Split',
    title: 'Write and read side by side',
    desktopOnly: true,
    icon: Columns2,
  },
  { mode: 'preview', label: 'Read', title: 'Read', icon: BookOpen },
];

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  rawContent,
  onContentChange,
  onCursorChange,
  viewMode,
  onViewModeChange,
  theme,
  isOnline = true,
  onToast,
  editorHandleRef,
}) => {
  const internalEditorRef = useRef<CodeMirrorEditorHandle | null>(null);
  const editorRef = editorHandleRef ?? internalEditorRef;
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const segmentedRef = useRef<HTMLDivElement | null>(null);
  const modeButtonRefs = useRef<Record<ViewMode, HTMLButtonElement | null>>({
    edit: null,
    split: null,
    preview: null,
  });
  const [indicator, setIndicator] = useState<{
    readonly left: number;
    readonly width: number;
  } | null>(null);
  const [recentFormat, setRecentFormat] = useState<FormatAction | null>(null);
  const [isHeadingMenuOpen, setIsHeadingMenuOpen] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const headingMenuRef = useRef<HTMLDivElement | null>(null);
  const formatTimerRef = useRef<number | null>(null);

  const canEdit = viewMode === 'edit' || viewMode === 'split';

  const measureIndicator = useCallback(() => {
    const activeBtn = modeButtonRefs.current[viewMode];
    if (!activeBtn || activeBtn.offsetWidth === 0) {
      setIndicator(null);
      return;
    }
    setIndicator({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
    });
  }, [viewMode]);

  useLayoutEffect(() => {
    measureIndicator();
  }, [measureIndicator]);

  useEffect(() => {
    const container = segmentedRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      measureIndicator();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [measureIndicator]);

  useEffect(() => {
    if (!isHeadingMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        headingMenuRef.current &&
        !headingMenuRef.current.contains(event.target as Node)
      ) {
        setIsHeadingMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsHeadingMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isHeadingMenuOpen]);

  useEffect(() => {
    return () => {
      if (formatTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(formatTimerRef.current);
      }
    };
  }, []);

  const handleApplyFormat = (action: FormatAction) => {
    editorRef.current?.applyFormat(action);
    setRecentFormat(action);
    if (typeof window !== 'undefined') {
      if (formatTimerRef.current !== null) {
        window.clearTimeout(formatTimerRef.current);
      }
      formatTimerRef.current = window.setTimeout(() => {
        setRecentFormat(null);
        formatTimerRef.current = null;
      }, 260);
    }
  };

  const handleUploadImages = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      if (!isOnline) {
        onToast?.('error', 'You are offline. Reconnect to upload images.');
        return;
      }

      setIsUploadingImage(true);
      const insertedSnippets: string[] = [];
      let failedCount = 0;
      let lastError = '';

      try {
        for (const file of files) {
          try {
            const uploaded = await uploadImageAsset(file);
            const alt = extractAltTextFromFilename(uploaded.filename);
            insertedSnippets.push(`![${alt}](${uploaded.url})`);
          } catch (err: unknown) {
            failedCount += 1;
            lastError =
              err instanceof Error ? err.message : 'Failed to upload image.';
          }
        }

        if (insertedSnippets.length > 0) {
          editorRef.current?.insertText(`${insertedSnippets.join('\n')}\n`);
          if (failedCount === 0) {
            onToast?.(
              'success',
              insertedSnippets.length === 1
                ? 'Image uploaded'
                : `${insertedSnippets.length} images uploaded`,
            );
          }
        }

        if (failedCount > 0) {
          onToast?.('error', lastError);
        }
      } finally {
        setIsUploadingImage(false);
        if (imageInputRef.current) {
          imageInputRef.current.value = '';
        }
      }
    },
    [isOnline, onToast],
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-canvas-light dark:bg-canvas-dark overflow-hidden">
      {/* Formatting & View Mode Toolbar */}
      <div className="h-11 shrink-0 border-b border-border-light dark:border-border-dark px-3 sm:px-4 flex items-center justify-between gap-2 bg-surface-light dark:bg-surface-dark">
        {canEdit ? (
          <div className="flex items-center gap-1 min-w-0">
            {/* Heading 1–6 & Paragraph Dropdown (outside overflow-x-auto so menu isn't clipped) */}
            <div ref={headingMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsHeadingMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={isHeadingMenuOpen}
                className={`h-8 inline-flex items-center gap-1 px-2 rounded-lg micro-press cursor-pointer ${
                  isHeadingMenuOpen ||
                  recentFormat === 'paragraph' ||
                  recentFormat?.startsWith('heading')
                    ? 'bg-brand-500/15 text-brand-500 dark:text-accent-soft'
                    : 'text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
                }`}
                title="Text style (Paragraph, Heading 1–6)"
                aria-label="Text style"
              >
                <Heading className="w-4 h-4" strokeWidth={1.5} />
                <ChevronDown
                  className={`w-3 h-3 opacity-75 transition-transform duration-150 ${
                    isHeadingMenuOpen ? 'rotate-180' : ''
                  }`}
                  strokeWidth={1.75}
                />
              </button>

              {isHeadingMenuOpen && (
                <div
                  role="menu"
                  aria-label="Text style options"
                  className="absolute left-0 mt-1.5 w-60 rounded-xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark shadow-lg py-1 z-50 micro-slide-down"
                >
                  {BLOCK_STYLE_OPTIONS.map(
                    ({
                      action,
                      label,
                      syntax,
                      hierarchy,
                      indentClass,
                      previewClass,
                      icon: Icon,
                    }) => (
                      <button
                        key={action}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsHeadingMenuOpen(false);
                          handleApplyFormat(action);
                        }}
                        className="w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-text-primary-light dark:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark transition-colors cursor-pointer"
                      >
                        <span className={`flex items-center gap-1.5 min-w-0 ${indentClass ?? ''}`}>
                          <Icon
                            className="w-3.5 h-3.5 text-text-secondary-light dark:text-text-secondary-dark shrink-0"
                            strokeWidth={1.5}
                          />
                          {hierarchy && (
                            <span className="text-brand-500 dark:text-accent-soft font-medium text-xs tabular-nums shrink-0">
                              {hierarchy}
                            </span>
                          )}
                          <span className={`${previewClass} truncate`}>{label}</span>
                        </span>
                        <span className="font-mono text-[10px] text-text-muted-light dark:text-text-muted-dark shrink-0">
                          {syntax}
                        </span>
                      </button>
                    ),
                  )}
                </div>
              )}
            </div>

            <span
              aria-hidden="true"
              className="h-4 w-px bg-border-light dark:bg-border-dark shrink-0 mx-0.5"
            />

            <div className="flex items-center gap-0.5 overflow-x-auto min-w-0">
              {FORMAT_TOOLS.map(({ action, label, icon: Icon }) => {
                const isFlashing = recentFormat === action;
                return (
                  <button
                    key={action}
                    type="button"
                    onClick={() => handleApplyFormat(action)}
                    className={`h-8 w-8 inline-flex items-center justify-center rounded-lg micro-press shrink-0 cursor-pointer ${
                      isFlashing
                        ? 'bg-brand-500/15 text-brand-500 dark:text-accent-soft'
                        : 'text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
                    }`}
                    title={label}
                    aria-label={label}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                );
              })}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml,image/avif"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    void handleUploadImages(Array.from(e.target.files));
                  }
                }}
              />
              <button
                type="button"
                disabled={isUploadingImage || !isOnline}
                onClick={() => imageInputRef.current?.click()}
                className="h-8 w-8 inline-flex items-center justify-center rounded-lg micro-press shrink-0 cursor-pointer text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark disabled:opacity-45 disabled:pointer-events-none"
                title="Insert image (max 1 MB)"
                aria-label="Insert image"
              >
                {isUploadingImage ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                ) : (
                  <ImagePlus className="w-4 h-4" strokeWidth={1.5} />
                )}
              </button>
            </div>
          </div>
        ) : (
          <span className="text-xs text-text-muted-light dark:text-text-muted-dark px-2 micro-pane-in">
            Reading view
          </span>
        )}

        <div
          ref={segmentedRef}
          role="tablist"
          aria-label="Editor view mode"
          className="relative flex items-center gap-0.5 bg-surface-muted-light dark:bg-canvas-dark p-1 rounded-lg shrink-0"
        >
          {indicator && (
            <span
              aria-hidden="true"
              style={{
                width: `${indicator.width}px`,
                transform: `translateX(${indicator.left - 4}px)`,
              }}
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-md bg-surface-light dark:bg-surface-muted-dark shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-none transition-[transform,width] duration-200 ease-[var(--ease-calm)]"
            />
          )}
          {VIEW_MODES.map(({ mode, label, title, desktopOnly, icon: Icon }) => {
            const isSelected = viewMode === mode;
            return (
              <button
                key={mode}
                ref={(el) => {
                  modeButtonRefs.current[mode] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onViewModeChange(mode)}
                className={`relative z-10 h-7 items-center gap-1.5 px-2.5 text-xs font-medium rounded-md transition-colors duration-150 cursor-pointer ${
                  desktopOnly ? 'hidden sm:inline-flex' : 'inline-flex'
                } ${
                  isSelected
                    ? 'text-text-primary-light dark:text-text-primary-dark'
                    : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
                } ${
                  !indicator && isSelected
                    ? 'bg-surface-light dark:bg-surface-muted-dark shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-none'
                    : ''
                }`}
                title={title}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Split / Single Workspace Content */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {(viewMode === 'edit' || viewMode === 'split') && (
          <div
            className={`h-full flex flex-col min-w-0 micro-pane-in ${
              viewMode === 'split'
                ? 'w-full sm:w-1/2 border-r border-border-light dark:border-border-dark'
                : 'w-full'
            }`}
          >
            <CodeMirrorEditor
              editorRef={editorRef}
              value={rawContent}
              onChange={onContentChange}
              onCursorChange={onCursorChange}
              onImageFiles={(files) => void handleUploadImages(files)}
              theme={theme}
            />
          </div>
        )}

        {(viewMode === 'preview' || viewMode === 'split') && (
          <div
            className={`h-full overflow-y-auto bg-surface-light dark:bg-surface-dark micro-pane-in ${
              viewMode === 'split' ? 'hidden sm:block sm:w-1/2' : 'w-full'
            }`}
          >
            <div
              className={`px-6 py-8 sm:px-10 sm:py-10 ${
                viewMode === 'preview' ? 'max-w-3xl mx-auto' : 'max-w-2xl'
              }`}
            >
              <MarkdownPreview rawContent={rawContent} theme={theme} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
