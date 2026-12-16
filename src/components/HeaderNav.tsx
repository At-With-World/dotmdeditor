import React, { useEffect, useRef } from 'react';
import { Link } from '@tanstack/react-router';
import {
  Check,
  CircleHelp,
  Feather,
  Globe,
  Loader2,
  LogOut,
  PanelLeft,
  PanelLeftClose,
  Plug,
  Save,
  Share2,
} from 'lucide-react';
import type { ThemeMode } from '../domain/entities/ui';
import { useActionFeedback } from '../lib/use-action-feedback';
import { ExportMenu } from './ExportMenu';
import { ThemeToggleButton } from './ThemeToggleButton';

interface HeaderNavProps {
  readonly title: string;
  readonly onTitleChange: (newTitle: string) => void;
  readonly isSynced: boolean;
  readonly isSaving: boolean;
  readonly isShared: boolean;
  readonly isExportingPdf: boolean;
  readonly isOnline: boolean;
  readonly isSidebarOpen: boolean;
  readonly showDocumentControls: boolean;
  readonly userName: string;
  readonly theme: ThemeMode;
  readonly onToggleTheme: () => void;
  readonly onToggleSidebar: () => void;
  readonly onManualSave: () => void;
  readonly onExportMarkdown: () => void;
  readonly onExportPdf: () => void;
  readonly onOpenShare: () => void;
  readonly onOpenMcp: () => void;
  readonly onOpenHelp: () => void;
  readonly onLogout: () => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  title,
  onTitleChange,
  isSynced,
  isSaving,
  isShared,
  isExportingPdf,
  isOnline,
  isSidebarOpen,
  showDocumentControls,
  userName,
  theme,
  onToggleTheme,
  onToggleSidebar,
  onManualSave,
  onExportMarkdown,
  onExportPdf,
  onOpenShare,
  onOpenMcp,
  onOpenHelp,
  onLogout,
}) => {
  const saveFeedback = useActionFeedback(1600);
  const prevSavingRef = useRef(isSaving);

  useEffect(() => {
    const wasSaving = prevSavingRef.current;
    prevSavingRef.current = isSaving;

    if (wasSaving && !isSaving && isSynced && showDocumentControls) {
      saveFeedback.confirm();
    } else if (!isSynced && saveFeedback.isConfirmed) {
      saveFeedback.reset();
    }
  }, [isSaving, isSynced, saveFeedback, showDocumentControls]);

  return (
    <header className="h-14 shrink-0 border-b border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark px-3 sm:px-4 flex items-center justify-between gap-2 z-30">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark micro-press cursor-pointer shrink-0"
          aria-label={isSidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          title={isSidebarOpen ? 'Hide sidebar (⌘\\)' : 'Show sidebar (⌘\\)'}
        >
          {isSidebarOpen ? (
            <PanelLeftClose className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <PanelLeft className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>

        <Link
          to="/editor"
          className="group flex items-center gap-2 px-1.5 py-1 rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark micro-press shrink-0"
        >
          <Feather
            className="w-4 h-4 text-brand-500 dark:text-accent-soft transition-transform duration-200 ease-[var(--ease-calm)] group-hover:-rotate-6"
            strokeWidth={1.5}
          />
          <span className="font-medium text-sm text-text-primary-light dark:text-text-primary-dark hidden sm:inline">
            dotmdeditor
          </span>
        </Link>

        {showDocumentControls && (
          <>
            <span
              aria-hidden="true"
              className="text-border-light dark:text-border-dark select-none hidden sm:inline"
            >
              /
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              className="h-8 bg-transparent font-medium text-sm text-text-primary-light dark:text-text-primary-dark px-2 rounded-lg focus:outline-none focus:bg-canvas-light dark:focus:bg-canvas-dark focus:ring-2 focus:ring-brand-500/40 hover:bg-surface-muted-light/70 dark:hover:bg-surface-muted-dark/70 max-w-[180px] sm:max-w-xs truncate transition-[background-color,box-shadow] duration-150"
              placeholder="Untitled note"
              aria-label="Note title"
            />
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {showDocumentControls && (
          <>
            <div
              aria-live="polite"
              className="hidden md:flex items-center gap-2 px-2 text-xs text-text-muted-light dark:text-text-muted-dark"
            >
              {!isOnline ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-warning" />
                  <span>Offline</span>
                </>
              ) : isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-500 dark:text-accent-soft" strokeWidth={1.5} />
                  <span>Saving</span>
                </>
              ) : isSynced ? (
                <>
                  <span
                    key={`saved-dot-${saveFeedback.cycle}`}
                    className={`w-2 h-2 rounded-full bg-success ${saveFeedback.isConfirmed ? 'micro-pop' : ''}`}
                  />
                  <span className={saveFeedback.isConfirmed ? 'text-success font-medium transition-colors duration-200' : ''}>
                    Saved
                  </span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-brand-500 dark:bg-accent-soft micro-ink-pulse" />
                  <span>Unsaved</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onManualSave}
              disabled={!isOnline || isSaving}
              className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium micro-press disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${
                saveFeedback.isConfirmed
                  ? 'border border-success/40 bg-emerald-500/10 text-success'
                  : !isSynced
                    ? 'bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90'
                    : 'border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark text-text-primary-light dark:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark'
              }`}
              title="Save note (⌘S)"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
              ) : saveFeedback.isConfirmed ? (
                <Check
                  key={`save-check-${saveFeedback.cycle}`}
                  className="w-3.5 h-3.5 micro-check-draw"
                  strokeWidth={2}
                />
              ) : (
                <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
              <span className="hidden sm:inline">
                {isSaving ? 'Saving' : saveFeedback.isConfirmed ? 'Saved' : 'Save'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenShare}
              disabled={!isOnline}
              className={`h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-lg text-xs font-medium border micro-press cursor-pointer disabled:opacity-45 disabled:pointer-events-none ${
                isShared
                  ? 'border-success/40 bg-emerald-500/10 text-success hover:bg-emerald-500/15'
                  : 'border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark'
              }`}
              title={isShared ? 'Manage share link' : 'Share note'}
            >
              {isShared ? (
                <Globe className="w-3.5 h-3.5" strokeWidth={1.5} />
              ) : (
                <Share2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
              <span className="hidden lg:inline">{isShared ? 'Shared' : 'Share'}</span>
            </button>

            <ExportMenu
              allowMarkdown
              allowPdf
              isExportingPdf={isExportingPdf}
              onExportMarkdown={onExportMarkdown}
              onExportPdf={onExportPdf}
              compactLabel
            />
          </>
        )}

        <button
          type="button"
          onClick={onOpenMcp}
          className="h-8 inline-flex items-center gap-1.5 px-2 sm:px-2.5 rounded-lg text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark micro-press cursor-pointer"
          title="Connect AI Agents via MCP"
          aria-label="Connect AI Agents via MCP"
        >
          <Plug className="w-4 h-4" strokeWidth={1.5} />
          <span className="hidden lg:inline">MCP</span>
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          className="h-8 inline-flex items-center gap-1.5 px-2 sm:px-2.5 rounded-lg text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark micro-press cursor-pointer"
          title="Markdown Guide (⌘/)"
          aria-label="Open Markdown Guide"
        >
          <CircleHelp className="w-4 h-4" strokeWidth={1.5} />
          <span className="hidden lg:inline">Guide</span>
        </button>

        <ThemeToggleButton theme={theme} onToggle={onToggleTheme} size="sm" />

        <div className="flex items-center gap-2 border-l pl-2 sm:pl-3 border-border-light dark:border-border-dark">
          <div className="w-7 h-7 rounded-full bg-surface-muted-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark flex items-center justify-center text-xs font-medium shrink-0">
            {userName.slice(0, 1).toUpperCase() || 'U'}
          </div>
          <span className="text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark hidden md:inline max-w-[120px] truncate">
            {userName}
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-text-secondary-light dark:text-text-secondary-dark hover:text-error micro-press cursor-pointer"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </header>
  );
};
