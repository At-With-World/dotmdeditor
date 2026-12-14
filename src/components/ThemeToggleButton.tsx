import React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../domain/entities/ui';

interface ThemeToggleButtonProps {
  readonly theme: ThemeMode;
  readonly onToggle: () => void;
  readonly size?: 'sm' | 'md';
}

export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({
  theme,
  onToggle,
  size = 'sm',
}) => {
  const sizeClass = size === 'md' ? 'h-9 w-9' : 'h-8 w-8';

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`${sizeClass} inline-flex items-center justify-center rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark micro-press cursor-pointer`}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
    >
      {theme === 'dark' ? (
        <Sun key="sun" className="w-4 h-4 micro-theme-icon" strokeWidth={1.5} />
      ) : (
        <Moon key="moon" className="w-4 h-4 micro-theme-icon" strokeWidth={1.5} />
      )}
    </button>
  );
};
