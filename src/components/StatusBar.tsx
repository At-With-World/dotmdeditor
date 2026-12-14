import React from 'react';
import { WifiOff } from 'lucide-react';
import { estimateReadingMinutes } from '../domain/services/markdown';
import type { ViewMode } from '../domain/entities/ui';

interface StatusBarProps {
  readonly line: number;
  readonly wordCount: number;
  readonly isOnline: boolean;
  readonly viewMode: ViewMode;
}

const VIEW_LABELS: Record<ViewMode, string> = {
  edit: 'Write',
  split: 'Split',
  preview: 'Read',
};

export const StatusBar: React.FC<StatusBarProps> = ({
  line,
  wordCount,
  isOnline,
  viewMode,
}) => {
  const readingMinutes = estimateReadingMinutes(wordCount);

  return (
    <footer className="h-8 shrink-0 border-t border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark px-4 flex items-center justify-between text-xs text-text-muted-light dark:text-text-muted-dark select-none z-10 tabular-nums">
      <div className="flex items-center gap-4">
        <span>{VIEW_LABELS[viewMode]}</span>
        <span>
          {wordCount} {wordCount === 1 ? 'word' : 'words'}
        </span>
        {readingMinutes > 0 && (
          <span className="hidden sm:inline">{readingMinutes} min read</span>
        )}
      </div>

      <div className="flex items-center gap-4">
        <span className="hidden sm:inline">Line {line}</span>
        {isOnline ? (
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-success inline-block" />
            <span>Online</span>
          </span>
        ) : (
          <span className="text-warning flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Offline, saved on this device</span>
          </span>
        )}
      </div>
    </footer>
  );
};
