import React from 'react';
import {
  Calculator,
  Columns,
  Edit3,
  Eye,
  FileCode2,
  Network,
} from 'lucide-react';
import type { CursorPosition, ThemeMode, ViewMode } from '../shared/types';
import { CodeMirrorEditor } from './CodeMirrorEditor';
import { MarkdownPreview } from './MarkdownPreview';

interface EditorWorkspaceProps {
  readonly rawContent: string;
  readonly onContentChange: (content: string) => void;
  readonly onCursorChange: (pos: CursorPosition) => void;
  readonly viewMode: ViewMode;
  readonly onViewModeChange: (mode: ViewMode) => void;
  readonly theme: ThemeMode;
}

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  rawContent,
  onContentChange,
  onCursorChange,
  viewMode,
  onViewModeChange,
  theme,
}) => {
  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-canvas-light dark:bg-canvas-dark overflow-hidden">
      {/* View Mode & Active Plugins Toolbar */}
      <div className="h-10 shrink-0 border-b border-border-light dark:border-border-dark px-3 sm:px-4 flex items-center justify-between gap-2 bg-surface-light/80 dark:bg-surface-dark/80">
        <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-text-secondary-light dark:text-text-secondary-dark overflow-x-auto">
          <span className="inline-flex items-center gap-1 bg-surface-muted-light dark:bg-surface-muted-dark px-2 py-0.5 rounded-md shrink-0">
            <FileCode2 className="w-3.5 h-3.5 text-brand-500" />
            <span className="hidden sm:inline">YAML Frontmatter</span>
            <span className="sm:hidden">YAML</span>
          </span>
          <span className="inline-flex items-center gap-1 bg-surface-muted-light dark:bg-surface-muted-dark px-2 py-0.5 rounded-md shrink-0">
            <Network className="w-3.5 h-3.5 text-accent-blue dark:text-sky-400" />
            <span>Mermaid</span>
          </span>
          <span className="inline-flex items-center gap-1 bg-surface-muted-light dark:bg-surface-muted-dark px-2 py-0.5 rounded-md shrink-0">
            <Calculator className="w-3.5 h-3.5 text-success" />
            <span>KaTeX</span>
          </span>
        </div>

        <div className="flex items-center gap-0.5 bg-surface-muted-light dark:bg-surface-muted-dark p-0.5 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => onViewModeChange('edit')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
              viewMode === 'edit'
                ? 'bg-canvas-light dark:bg-surface-dark text-text-primary-light dark:text-text-primary-dark shadow-xs'
                : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
            }`}
            title="Edit Mode"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('split')}
            className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
              viewMode === 'split'
                ? 'bg-canvas-light dark:bg-surface-dark text-text-primary-light dark:text-text-primary-dark shadow-xs'
                : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
            }`}
            title="Split View"
          >
            <Columns className="w-3.5 h-3.5" />
            <span>Split</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('preview')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
              viewMode === 'preview'
                ? 'bg-canvas-light dark:bg-surface-dark text-text-primary-light dark:text-text-primary-dark shadow-xs'
                : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
            }`}
            title="Preview Mode"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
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
              value={rawContent}
              onChange={onContentChange}
              onCursorChange={onCursorChange}
              theme={theme}
            />
          </div>
        )}

        {(viewMode === 'preview' || viewMode === 'split') && (
          <div
            className={`h-full overflow-y-auto bg-surface-light/40 dark:bg-canvas-dark/60 ${
              viewMode === 'split' ? 'hidden sm:block sm:w-1/2' : 'w-full'
            }`}
          >
            <div
              className={`p-4 sm:p-6 ${
                viewMode === 'preview' ? 'max-w-4xl mx-auto' : ''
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
