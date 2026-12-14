import { useCallback, useEffect, useState } from 'react';
import type { ThemeMode } from '../domain/entities/ui';
import {
  loadStoredTheme,
  persistTheme,
} from '../infrastructure/browser/preferences.storage';

export function useTheme(): {
  readonly theme: ThemeMode;
  readonly toggleTheme: () => void;
} {
  const [theme, setTheme] = useState<ThemeMode>('dark');

  useEffect(() => {
    const initial = loadStoredTheme();
    setTheme(initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      persistTheme(next);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}
