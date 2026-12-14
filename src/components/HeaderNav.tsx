import React from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  FileCode,
  Loader2,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  Save,
  Sun,
  WifiOff,
} from 'lucide-react';
import type { ThemeMode } from '../shared/types';

interface HeaderNavProps {
  readonly title: string;
  readonly onTitleChange: (newTitle: string) => void;
  readonly isSynced: boolean;
  readonly isSaving: boolean;
  readonly isOnline: boolean;
  readonly isSidebarOpen: boolean;
  readonly showDocumentControls: boolean;
  readonly userName: string;
  readonly theme: ThemeMode;
  readonly onToggleTheme: () => void;
  readonly onToggleSidebar: () => void;
  readonly onManualSave: () => void;
  readonly onExportMarkdown: () => void;
  readonly onLogout: () => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  title,
  onTitleChange,
  isSynced,
  isSaving,
  isOnline,
  isSidebarOpen,
  showDocumentControls,
  userName,
  theme,
  onToggleTheme,
  onToggleSidebar,
  onManualSave,
  onExportMarkdown,
  onLogout,
}) => {
  return (
    <header className="h-14 shrink-0 border-b border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark px-3 sm:px-4 flex items-center justify-between gap-2 z-20">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-2 rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark transition-colors duration-150"
          aria-label="Toggle Sidebar"
          title={isSidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
        >
          {isSidebarOpen ? (
            <PanelLeftClose className="w-5 h-5" />
          ) : (
            <Menu className="w-5 h-5" />
          )}
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <div className="bg-brand-500 p-1.5 rounded-lg text-white shadow-xs">
            <FileCode className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <span className="font-bold text-text-primary-light dark:text-text-primary-dark tracking-tight hidden sm:inline">
            dotmdeditor
          </span>
        </div>

        {showDocumentControls && (
          <>
            <div className="h-4 w-px bg-border-light dark:bg-border-dark hidden sm:block shrink-0" />
            <input
              type="text"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              className="bg-transparent font-medium text-sm text-text-primary-light dark:text-text-primary-dark px-2 py-1 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/60 hover:bg-surface-light dark:hover:bg-surface-dark max-w-[160px] sm:max-w-xs truncate transition-colors"
              placeholder="Untitled Document"
              aria-label="Document Title"
            />
          </>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {showDocumentControls && (
          <>
            <div className="hidden md:flex items-center gap-1.5 text-xs text-text-secondary-light dark:text-text-secondary-dark bg-surface-muted-light dark:bg-surface-dark border border-border-light dark:border-border-dark px-2.5 py-1 rounded-md">
              {!isOnline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-warning" />
                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                    Offline Draft
                  </span>
                </>
              ) : isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 text-brand-500 animate-spin" />
                  <span>Syncing...</span>
                </>
              ) : isSynced ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                  <span>Cloud Synced</span>
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5 text-warning" />
                  <span>Unsaved</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onManualSave}
              disabled={!isOnline || isSaving}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-brand-500 hover:bg-brand-600 text-white transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
              title="Save to Cloudflare D1"
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Save</span>
            </button>

            <button
              type="button"
              onClick={onExportMarkdown}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark transition-colors cursor-pointer"
              title="Export .md file"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Export .md</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          className="p-2 rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark transition-colors cursor-pointer"
          aria-label="Toggle Color Theme"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="flex items-center gap-2 border-l pl-2 sm:pl-3 border-border-light dark:border-border-dark">
          <div className="w-7 h-7 rounded-full bg-brand-500/15 text-brand-600 dark:text-brand-500 flex items-center justify-center text-xs font-bold uppercase shrink-0">
            {userName.slice(0, 1) || 'U'}
          </div>
          <span className="text-sm font-medium text-text-primary-light dark:text-text-primary-dark hidden md:inline max-w-[120px] truncate">
            {userName}
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-text-secondary-light dark:text-text-secondary-dark hover:text-error transition-colors cursor-pointer"
            title="Logout"
            aria-label="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
