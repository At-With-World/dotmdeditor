import React, { useRef } from 'react';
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

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  rawContent,
  onContentChange,
  onCursorChange,
  viewMode,
  onViewModeChange,
  theme,
}) => {
  const editorRef = useRef<CodeMirrorEditorHandle | null>(null);
  const canEdit = viewMode === 'edit' || viewMode === 'split';

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-canvas-light dark:bg-canvas-dark overflow-hidden">
      {/* Formatting & View Mode Toolbar */}
      <div className="h-11 shrink-0 border-b border-border-light dark:border-border-dark px-3 sm:px-4 flex items-center justify-between gap-2 bg-surface-light dark:bg-surface-dark">
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {canEdit ? (
            FORMAT_TOOLS.map(({ action, label, icon: Icon }) => (
              <button
                key={action}
                type="button"
                onClick={() => editorRef.current?.applyFormat(action)}
                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark transition-colors duration-150 shrink-0 cursor-pointer"
                title={label}
                aria-label={label}
              >
                <Icon className="w-4 h-4" strokeWidth={1.5} />
              </button>
            ))
          ) : (
            <span className="text-xs text-text-muted-light dark:text-text-muted-dark px-2">
              Reading view
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 bg-surface-muted-light dark:bg-canvas-dark p-1 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => onViewModeChange('edit')}
            className={`h-7 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-md transition-colors duration-150 cursor-pointer ${
              viewMode === 'edit'
                ? 'bg-surface-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-none'
                : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
            }`}
            title="Write"
          >
            <PenLine className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Write</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('split')}
            className={`hidden sm:inline-flex h-7 items-center gap-1.5 px-2.5 text-xs font-medium rounded-md transition-colors duration-150 cursor-pointer ${
              viewMode === 'split'
                ? 'bg-surface-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-none'
                : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
            }`}
            title="Write and read side by side"
          >
            <Columns2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Split</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('preview')}
            className={`h-7 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-md transition-colors duration-150 cursor-pointer ${
              viewMode === 'preview'
                ? 'bg-surface-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-none'
                : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
            }`}
            title="Read"
          >
            <BookOpen className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Read</span>
          </button>
        </div>
      </div>

      {/* Split / Single Workspace Content */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {(viewMode === 'edit' || viewMode === 'split') && (
          <div
            className={`h-full flex flex-col min-w-0 ${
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
            className={`h-full overflow-y-auto bg-surface-light dark:bg-surface-dark ${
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
