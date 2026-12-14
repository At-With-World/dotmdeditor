import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bold,
  BookOpen,
  Columns2,
  Heading2,
  Italic,
  Link2,
  List,
  ListChecks,
  PenLine,
  Quote,
} from 'lucide-react';
import type { CursorPosition, ThemeMode, ViewMode } from '../domain/entities/ui';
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
}

const FORMAT_TOOLS: ReadonlyArray<{
  readonly action: FormatAction;
  readonly label: string;
  readonly icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { action: 'heading', label: 'Heading', icon: Heading2 },
  { action: 'bold', label: 'Bold', icon: Bold },
  { action: 'italic', label: 'Italic', icon: Italic },
  { action: 'list', label: 'Bullet list', icon: List },
  { action: 'checklist', label: 'Checklist', icon: ListChecks },
  { action: 'quote', label: 'Quote', icon: Quote },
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
}) => {
  const editorRef = useRef<CodeMirrorEditorHandle | null>(null);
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

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-canvas-light dark:bg-canvas-dark overflow-hidden">
      {/* Formatting & View Mode Toolbar */}
      <div className="h-11 shrink-0 border-b border-border-light dark:border-border-dark px-3 sm:px-4 flex items-center justify-between gap-2 bg-surface-light dark:bg-surface-dark">
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {canEdit ? (
            FORMAT_TOOLS.map(({ action, label, icon: Icon }) => {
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
            })
          ) : (
            <span className="text-xs text-text-muted-light dark:text-text-muted-dark px-2 micro-pane-in">
              Reading view
            </span>
          )}
        </div>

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
