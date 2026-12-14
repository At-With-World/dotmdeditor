import React from 'react';
import { CheckCircle2, WifiOff } from 'lucide-react';
import type { ViewMode } from '../shared/types';

interface StatusBarProps {
  readonly line: number;
  readonly col: number;
  readonly wordCount: number;
  readonly isOnline: boolean;
  readonly viewMode: ViewMode;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  line,
  col,
  wordCount,
  isOnline,
  viewMode,
}) => {
  return (
    <footer className="h-8 shrink-0 border-t border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark px-3 sm:px-4 flex items-center justify-between text-xs text-text-secondary-light dark:text-text-secondary-dark select-none z-20">
      <div className="flex items-center gap-3 sm:gap-4">
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-success" />
          <span className="capitalize font-medium">{viewMode} Mode</span>
        </span>
        <span className="hidden sm:inline">UTF-8</span>
        <span className="hidden md:inline">Markdown (GFM)</span>
      </div>

      <div className="flex items-center gap-3 sm:gap-4">
        <span className="hidden sm:inline">{wordCount} words</span>
        <span>
          Line {line}, Col {col}
        </span>
        {isOnline ? (
          <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 font-medium">
            <span className="w-2 h-2 rounded-full bg-success inline-block" />
            <span>Online</span>
          </span>
        ) : (
          <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1.5 font-medium">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Offline — saving locally</span>
          </span>
        )}
      </div>
    </footer>
  );
};
