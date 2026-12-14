import React from 'react';
import { Link } from '@tanstack/react-router';
import {
  Download,
  Feather,
  Globe,
  Loader2,
  LogOut,
  Moon,
  PanelLeft,
  PanelLeftClose,
  Save,
  Share2,
  Sun,
} from 'lucide-react';
import type { ThemeMode } from '../domain/entities/ui';

interface HeaderNavProps {
  readonly title: string;
  readonly onTitleChange: (newTitle: string) => void;
  readonly isSynced: boolean;
  readonly isSaving: boolean;
  readonly isShared: boolean;
  readonly isOnline: boolean;
  readonly isSidebarOpen: boolean;
  readonly showDocumentControls: boolean;
  readonly userName: string;
  readonly theme: ThemeMode;
  readonly onToggleTheme: () => void;
  readonly onToggleSidebar: () => void;
  readonly onManualSave: () => void;
  readonly onExportMarkdown: () => void;
  readonly onOpenShare: () => void;
  readonly onLogout: () => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  title,
  onTitleChange,
  isSynced,
  isSaving,
  isShared,
  isOnline,
  isSidebarOpen,
  showDocumentControls,
  userName,
  theme,
  onToggleTheme,
  onToggleSidebar,
  onManualSave,
  onExportMarkdown,
  onOpenShare,
  onLogout,
}) => {
  return (
    <header className="h-14 shrink-0 border-b border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark px-3 sm:px-4 flex items-center justify-between gap-2 z-30">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark transition-colors duration-150 cursor-pointer shrink-0"
          aria-label={isSidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          title={isSidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
        >
          {isSidebarOpen ? (
            <PanelLeftClose className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <PanelLeft className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>

        <Link
          to="/editor"
          className="flex items-center gap-2 px-1.5 py-1 rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark transition-colors duration-150 shrink-0"
        >
          <Feather
            className="w-4 h-4 text-brand-500 dark:text-accent-soft"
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
              className="h-8 bg-transparent font-medium text-sm text-text-primary-light dark:text-text-primary-dark px-2 rounded-lg focus:outline-none focus:bg-canvas-light dark:focus:bg-canvas-dark focus:ring-2 focus:ring-brand-500/40 hover:bg-surface-muted-light/70 dark:hover:bg-surface-muted-dark/70 max-w-[180px] sm:max-w-xs truncate transition-colors duration-150"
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
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
                  <span>Saving</span>
                </>
              ) : isSynced ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-success" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-brand-500 dark:bg-accent-soft" />
                  <span>Unsaved</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onManualSave}
              disabled={!isOnline || isSaving}
              className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium transition-[background-color,color,opacity,transform] duration-150 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${
                !isSynced
                  ? 'bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90'
                  : 'border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark text-text-primary-light dark:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark'
              }`}
              title="Save note"
            >
              <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Save</span>
            </button>

            <button
              type="button"
              onClick={onOpenShare}
              disabled={!isOnline}
              className={`h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-lg text-xs font-medium border transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:pointer-events-none ${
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

            <button
              type="button"
              onClick={onExportMarkdown}
              className="h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-lg text-xs font-medium border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark transition-colors duration-150 cursor-pointer"
              title="Download note"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden lg:inline">Download</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          className="h-8 w-8 inline-flex items-center justify-center rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark transition-colors duration-150 cursor-pointer"
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <Moon className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>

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
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-text-secondary-light dark:text-text-secondary-dark hover:text-error transition-colors duration-150 cursor-pointer"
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
